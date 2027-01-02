package pt.caostudios.caoatrevido.items;

import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import com.mojang.serialization.JsonOps;
import net.minecraft.ChatFormatting;
import net.minecraft.core.HolderLookup;
import net.minecraft.core.component.DataComponents;
import net.minecraft.core.registries.Registries;
import net.minecraft.nbt.CompoundTag;
import net.minecraft.network.chat.Component;
import net.minecraft.resources.RegistryOps;
import net.minecraft.resources.ResourceKey;
import net.minecraft.server.MinecraftServer;
import net.minecraft.util.Unit;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import net.minecraft.world.item.Rarity;
import net.minecraft.world.item.component.CustomData;
import net.minecraft.world.item.component.ItemLore;
import net.minecraft.world.item.enchantment.Enchantment;
import net.minecraft.world.item.enchantment.Enchantments;
import net.minecraft.world.level.storage.LevelResource;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.AtomicMoveNotSupportedException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Supplier;

/**
 * The shared server list (seeded with OP items, incl. the C_A Totem) plus
 * per-player personal deposits. Persisted as JSON in the world folder:
 * {@code <world>/cao-items.json}, so it survives server restarts for the
 * whole world/server. Saved on every change and on server stopping;
 * loaded on server started. No datapack needed.
 */
public final class ItemCatalog {
    public record Entry(TakePolicy.Scope scope, UUID owner, ItemStack stack) {}

    public static final int MAX_PER_LIST = 200;

    private final Path file;
    private final Supplier<HolderLookup.Provider> registries;
    private final List<ItemStack> serverItems = new ArrayList<>();
    private final Map<UUID, List<ItemStack>> personal = new LinkedHashMap<>();
    private boolean loaded;

    public ItemCatalog(MinecraftServer server) {
        this(server.getWorldPath(LevelResource.ROOT).resolve("cao-items.json"),
                server::registryAccess);
    }

    /** Testable constructor: explicit file + registry access (round-trip tests). */
    public ItemCatalog(Path file, Supplier<HolderLookup.Provider> registries) {
        this.file = file;
        this.registries = registries;
    }

    public Path file() {
        return file;
    }

    private RegistryOps<JsonElement> ops() {
        return RegistryOps.create(JsonOps.INSTANCE, registries.get());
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

    /** Writes the whole catalog (server + personal) atomically: tmp file, then move. */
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
            Path tmp = file().resolveSibling(file().getFileName() + ".tmp");
            Files.writeString(tmp, gson.toJson(root), StandardCharsets.UTF_8);
            try {
                Files.move(tmp, file(), StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
            } catch (AtomicMoveNotSupportedException e) {
                Files.move(tmp, file(), StandardCopyOption.REPLACE_EXISTING);
            }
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

    /** @return true if added. OP adds go to the server list; players deposit personally. Saves immediately. */
    public synchronized boolean add(boolean isOp, UUID player, ItemStack stack) {
        load();
        List<ItemStack> target = isOp ? serverItems : personal.computeIfAbsent(player, k -> new ArrayList<>());
        if (target.size() >= MAX_PER_LIST) return false;
        target.add(stack.copy());
        save();
        return true;
    }

    /** Removes an entry and saves immediately (withdraw/remove survive a restart/crash). */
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
        s.set(DataComponents.CUSTOM_NAME,
                Component.literal("C_A Totem").withStyle(ChatFormatting.GOLD, ChatFormatting.BOLD));
        s.set(DataComponents.LORE, new ItemLore(List.of(
                Component.literal("O totem do Cao Atrevido").withStyle(ChatFormatting.YELLOW),
                Component.literal("Segura-o: Resistência + Regeneração").withStyle(ChatFormatting.GRAY),
                Component.literal("Se te salvar: poder extra!").withStyle(ChatFormatting.GRAY))));
        CompoundTag tag = new CompoundTag();
        tag.putInt("ca_totem", 1);
        s.set(DataComponents.CUSTOM_DATA, CustomData.of(tag));
        s.set(DataComponents.ENCHANTMENT_GLINT_OVERRIDE, true);
        s.set(DataComponents.RARITY, Rarity.EPIC);
        return s;
    }

    public static boolean isCaTotem(ItemStack s) {
        if (s.isEmpty() || s.getItem() != Items.TOTEM_OF_UNDYING) return false;
        CustomData data = s.get(DataComponents.CUSTOM_DATA);
        return data != null && data.copyTag().getIntOr("ca_totem", 0) == 1;
    }

    private ItemStack named(Item item, int count, String name) {
        ItemStack s = new ItemStack(item, count);
        s.set(DataComponents.CUSTOM_NAME,
                Component.literal(name).withStyle(ChatFormatting.LIGHT_PURPLE, ChatFormatting.BOLD));
        s.set(DataComponents.UNBREAKABLE, Unit.INSTANCE);
        s.set(DataComponents.RARITY, Rarity.EPIC);
        return s;
    }

    private void enchant(ItemStack s, ResourceKey<Enchantment> key, int level) {
        // Optional lookup: in a real server the enchantment registry exists;
        // in a bare round-trip test it may not, and seeding must not crash.
        registries.get().lookup(Registries.ENCHANTMENT)
                .flatMap(registry -> registry.get(key))
                .ifPresent(holder -> s.enchant(holder, level));
    }

    private List<ItemStack> seedOpItems() {
        List<ItemStack> out = new ArrayList<>();
        out.add(caTotem());

        ItemStack sword = named(Items.NETHERITE_SWORD, 1, "Espada OP C_A");
        enchant(sword, Enchantments.SHARPNESS, 10);
        enchant(sword, Enchantments.LOOTING, 5);
        enchant(sword, Enchantments.FIRE_ASPECT, 3);
        out.add(sword);

        ItemStack pick = named(Items.NETHERITE_PICKAXE, 1, "Picareta OP C_A");
        enchant(pick, Enchantments.EFFICIENCY, 10);
        enchant(pick, Enchantments.FORTUNE, 5);
        out.add(pick);

        ItemStack bow = named(Items.BOW, 1, "Arco OP C_A");
        enchant(bow, Enchantments.POWER, 10);
        enchant(bow, Enchantments.INFINITY, 1);
        out.add(bow);

        ItemStack chest = named(Items.NETHERITE_CHESTPLATE, 1, "Peitoral OP C_A");
        enchant(chest, Enchantments.PROTECTION, 10);
        enchant(chest, Enchantments.THORNS, 5);
        out.add(chest);

        ItemStack elytra = named(Items.ELYTRA, 1, "Élitros OP C_A");
        enchant(elytra, Enchantments.UNBREAKING, 10);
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
