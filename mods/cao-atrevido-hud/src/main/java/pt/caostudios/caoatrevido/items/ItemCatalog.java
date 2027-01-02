package pt.caostudios.caoatrevido.items;

import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import com.mojang.serialization.JsonOps;
import net.minecraft.component.DataComponentTypes;
import net.minecraft.component.type.LoreComponent;
import net.minecraft.component.type.NbtComponent;
import net.minecraft.item.Item;
import net.minecraft.item.ItemStack;
import net.minecraft.item.Items;
import net.minecraft.nbt.NbtCompound;
import net.minecraft.registry.RegistryOps;
import net.minecraft.server.MinecraftServer;
import net.minecraft.text.Text;
import net.minecraft.util.Formatting;
import net.minecraft.util.Rarity;
import net.minecraft.util.WorldSavePath;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * The shared server list (seeded with OP items, incl. the C_A Totem) plus
 * per-player personal deposits. Persisted as JSON in the world folder:
 * {@code <world>/cao-items.json}. No datapack needed.
 */
public final class ItemCatalog {
    public record Entry(TakePolicy.Scope scope, UUID owner, ItemStack stack) {}

    public static final int MAX_PER_LIST = 200;

    private final MinecraftServer server;
    private final List<ItemStack> serverItems = new ArrayList<>();
    private final Map<UUID, List<ItemStack>> personal = new LinkedHashMap<>();
    private boolean loaded;

    public ItemCatalog(MinecraftServer server) {
        this.server = server;
    }

    private Path file() {
        return server.getSavePath(WorldSavePath.ROOT).resolve("cao-items.json");
    }

    private RegistryOps<JsonElement> ops() {
        return RegistryOps.of(JsonOps.INSTANCE, server.getRegistryManager());
    }

    public synchronized void load() {
        if (loaded) return;
        loaded = true;
        Path f = file();
        if (Files.exists(f)) {
            try {
                JsonObject root = JsonParser.parseString(Files.readString(f, StandardCharsets.UTF_8)).getAsJsonObject();
                serverItems.addAll(decodeList(root.getAsJsonArray("server")));
                JsonObject per = root.has("personal") ? root.getAsJsonObject("personal") : new JsonObject();
                for (Map.Entry<String, JsonElement> e : per.entrySet()) {
                    try {
                        personal.put(UUID.fromString(e.getKey()), decodeList(e.getValue().getAsJsonArray()));
                    } catch (IllegalArgumentException ignored) {
                        // skip malformed uuid keys
                    }
                }
                CaoItems.LOG.info("[C_A Items] Lista carregada: {} do servidor.", serverItems.size());
                return;
            } catch (Exception e) {
                CaoItems.LOG.error("[C_A Items] Falha a ler {} — a usar lista OP inicial.", f, e);
            }
        }
        serverItems.addAll(seedOpItems());
        save();
    }

    public synchronized void save() {
        JsonObject root = new JsonObject();
        root.add("server", encodeList(serverItems));
        JsonObject per = new JsonObject();
        personal.forEach((uuid, list) -> {
            if (!list.isEmpty()) per.add(uuid.toString(), encodeList(list));
        });
        root.add("personal", per);
        try {
            Files.createDirectories(file().getParent());
            Gson gson = new GsonBuilder().setPrettyPrinting().create();
            Files.writeString(file(), gson.toJson(root), StandardCharsets.UTF_8);
        } catch (IOException e) {
            CaoItems.LOG.error("[C_A Items] Falha a guardar a lista.", e);
        }
    }

    private JsonArray encodeList(List<ItemStack> list) {
        JsonArray arr = new JsonArray();
        for (ItemStack s : list) {
            ItemStack.CODEC.encodeStart(ops(), s).result().ifPresent(arr::add);
        }
        return arr;
    }

    private List<ItemStack> decodeList(JsonArray arr) {
        List<ItemStack> out = new ArrayList<>();
        if (arr == null) return out;
        for (JsonElement el : arr) {
            ItemStack.CODEC.parse(ops(), el).result()
                    .filter(s -> !s.isEmpty())
                    .ifPresent(out::add);
        }
        return out;
    }

    /** Entries visible to a player: server list first, then their own deposits. */
    public synchronized List<Entry> visibleTo(UUID player) {
        load();
        List<Entry> out = new ArrayList<>();
        for (ItemStack s : serverItems) out.add(new Entry(TakePolicy.Scope.SERVER, null, s));
        for (ItemStack s : personal.getOrDefault(player, List.of())) {
            out.add(new Entry(TakePolicy.Scope.PERSONAL, player, s));
        }
        return out;
    }

    /** @return true if added. OP adds go to the server list; players deposit personally. */
    public synchronized boolean add(boolean isOp, UUID player, ItemStack stack) {
        load();
        List<ItemStack> target = isOp ? serverItems : personal.computeIfAbsent(player, k -> new ArrayList<>());
        if (target.size() >= MAX_PER_LIST) return false;
        target.add(stack.copy());
        save();
        return true;
    }

    public synchronized void remove(Entry entry) {
        load();
        if (entry.scope() == TakePolicy.Scope.SERVER) {
            serverItems.remove(entry.stack());
        } else {
            List<ItemStack> list = personal.get(entry.owner());
            if (list != null) list.remove(entry.stack());
        }
        save();
    }

    // ---------- Seed: OP list, C_A Totem first (same item as the old datapack) ----------

    public static ItemStack caTotem() {
        ItemStack s = new ItemStack(Items.TOTEM_OF_UNDYING);
        s.set(DataComponentTypes.CUSTOM_NAME,
                Text.literal("C_A Totem").formatted(Formatting.GOLD, Formatting.BOLD));
        s.set(DataComponentTypes.LORE, new LoreComponent(List.of(
                Text.literal("O totem do Cao Atrevido").formatted(Formatting.YELLOW),
                Text.literal("Segura-o: Resistência + Regeneração").formatted(Formatting.GRAY),
                Text.literal("Se te salvar: poder extra!").formatted(Formatting.GRAY))));
        NbtCompound tag = new NbtCompound();
        tag.putInt("ca_totem", 1);
        s.set(DataComponentTypes.CUSTOM_DATA, NbtComponent.of(tag));
        s.set(DataComponentTypes.ENCHANTMENT_GLINT_OVERRIDE, true);
        s.set(DataComponentTypes.RARITY, Rarity.EPIC);
        return s;
    }

    public static boolean isCaTotem(ItemStack s) {
        if (s.isEmpty() || !s.isOf(Items.TOTEM_OF_UNDYING)) return false;
        NbtComponent data = s.get(DataComponentTypes.CUSTOM_DATA);
        // NbtCompound.getInt returns int up to 1.21.4, Optional<Integer> from
        // 1.21.5; reading the numeric element compiles everywhere. It must be
        // AbstractNbtNumber, not NbtInt: after a JSON codec round-trip
        // (cao-items.json) the value comes back as another numeric type.
        return data != null
                && data.copyNbt().get("ca_totem") instanceof net.minecraft.nbt.AbstractNbtNumber v
                && v.intValue() == 1;
    }

    private ItemStack named(Item item, int count, String name) {
        ItemStack s = new ItemStack(item, count);
        s.set(DataComponentTypes.CUSTOM_NAME,
                Text.literal(name).formatted(Formatting.LIGHT_PURPLE, Formatting.BOLD));
        s = unbreakable(ops(), s);
        s.set(DataComponentTypes.RARITY, Rarity.EPIC);
        return s;
    }

    /**
     * UnbreakableComponent(boolean) existed up to 1.21.4; from 1.21.5 the
     * component is a unit value. Same codec route as enchant(): try the
     * old {"show_in_tooltip":true} shape, then the unit {} shape, and
     * verify by re-encoding that the component stuck.
     */
    static ItemStack unbreakable(RegistryOps<JsonElement> ops, ItemStack stack) {
        JsonElement encoded = ItemStack.CODEC.encodeStart(ops, stack).result().orElse(null);
        if (!(encoded instanceof JsonObject root)) return stack;
        JsonObject withTooltip = new JsonObject();
        withTooltip.addProperty("show_in_tooltip", true);
        for (JsonObject value : new JsonObject[]{withTooltip, new JsonObject()}) {
            JsonObject copy = root.deepCopy();
            JsonObject components = copy.has("components")
                    ? copy.getAsJsonObject("components") : new JsonObject();
            components.add("minecraft:unbreakable", value);
            copy.add("components", components);
            var decoded = ItemStack.CODEC.parse(ops, copy).result();
            if (decoded.isPresent() && !decoded.get().isEmpty()
                    && decoded.get().contains(DataComponentTypes.UNBREAKABLE)) {
                return decoded.get();
            }
        }
        return stack;
    }

    /**
     * Adds an enchantment through the ItemStack codec instead of
     * addEnchantment(...): that method takes Enchantment on 1.20.6 and
     * RegistryEntry<Enchantment> on 1.21+, and the registry lookup was
     * renamed get(...) -> getOrThrow(...) in 1.21.2, so no single typed
     * call compiles on every supported version. The codec JSON is stable
     * data (registry ids), identical in named and intermediary runtime.
     * The enchantments component shape changed too: 1.20.6 wraps levels
     * in {"levels": {...}}, 1.21+ is a flat {id: level} map; try the
     * flat shape first, then the wrapped one, and keep the original
     * stack if both fail (seed item still usable, just unenchanted).
     */
    static ItemStack enchant(RegistryOps<JsonElement> ops, ItemStack stack, String id, int level) {
        JsonElement encoded = ItemStack.CODEC.encodeStart(ops, stack).result().orElse(null);
        if (!(encoded instanceof JsonObject root)) return stack;
        for (boolean wrapped : new boolean[]{false, true}) {
            JsonObject copy = root.deepCopy();
            JsonObject components = copy.has("components")
                    ? copy.getAsJsonObject("components") : new JsonObject();
            JsonObject ench = components.has("minecraft:enchantments")
                    ? components.getAsJsonObject("minecraft:enchantments") : new JsonObject();
            JsonObject levels = wrapped
                    ? (ench.has("levels") ? ench.getAsJsonObject("levels") : new JsonObject())
                    : ench;
            levels.addProperty("minecraft:" + id, level);
            if (wrapped) ench.add("levels", levels);
            components.add("minecraft:enchantments", ench);
            copy.add("components", components);
            var decoded = ItemStack.CODEC.parse(ops, copy).result();
            if (decoded.isPresent() && !decoded.get().isEmpty()
                    && hasEnchantment(ops, decoded.get(), id, level)) {
                return decoded.get();
            }
        }
        CaoItems.LOG.warn("[C_A Items] Encantamento {} não aplicado (codec).", id);
        return stack;
    }

    /** Verifies via re-encode, so a silently-ignored component shape is rejected. */
    private static boolean hasEnchantment(RegistryOps<JsonElement> ops, ItemStack stack, String id, int level) {
        JsonElement encoded = ItemStack.CODEC.encodeStart(ops, stack).result().orElse(null);
        if (!(encoded instanceof JsonObject root) || !root.has("components")) return false;
        JsonObject ench = root.getAsJsonObject("components").getAsJsonObject("minecraft:enchantments");
        if (ench == null) return false;
        JsonObject levels = ench.has("levels") ? ench.getAsJsonObject("levels") : ench;
        JsonElement v = levels.get("minecraft:" + id);
        return v != null && v.isJsonPrimitive() && v.getAsInt() == level;
    }

    private List<ItemStack> seedOpItems() {
        List<ItemStack> out = new ArrayList<>();
        out.add(caTotem());

        ItemStack sword = named(Items.NETHERITE_SWORD, 1, "Espada OP C_A");
        sword = enchant(ops(), sword, "sharpness", 10);
        sword = enchant(ops(), sword, "looting", 5);
        sword = enchant(ops(), sword, "fire_aspect", 3);
        out.add(sword);

        ItemStack pick = named(Items.NETHERITE_PICKAXE, 1, "Picareta OP C_A");
        pick = enchant(ops(), pick, "efficiency", 10);
        pick = enchant(ops(), pick, "fortune", 5);
        out.add(pick);

        ItemStack bow = named(Items.BOW, 1, "Arco OP C_A");
        bow = enchant(ops(), bow, "power", 10);
        bow = enchant(ops(), bow, "infinity", 1);
        out.add(bow);

        ItemStack chest = named(Items.NETHERITE_CHESTPLATE, 1, "Peitoral OP C_A");
        chest = enchant(ops(), chest, "protection", 10);
        chest = enchant(ops(), chest, "thorns", 5);
        out.add(chest);

        ItemStack elytra = named(Items.ELYTRA, 1, "Élitros OP C_A");
        elytra = enchant(ops(), elytra, "unbreaking", 10);
        out.add(elytra);

        out.add(new ItemStack(Items.ENCHANTED_GOLDEN_APPLE, 64));
        out.add(new ItemStack(Items.NETHERITE_BLOCK, 64));
        out.add(new ItemStack(Items.BEDROCK, 64));
        out.add(new ItemStack(Items.BARRIER, 64));
        out.add(new ItemStack(Items.COMMAND_BLOCK, 1));
        out.add(new ItemStack(Items.TOTEM_OF_UNDYING, 16));
        return out;
    }
}
