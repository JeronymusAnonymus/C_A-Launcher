package pt.caostudios.caoatrevido.items;

import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import net.minecraft.enchantment.Enchantment;
import net.minecraft.enchantment.Enchantments;
import net.minecraft.item.Item;
import net.minecraft.item.ItemStack;
import net.minecraft.item.Items;
import net.minecraft.nbt.NbtCompound;
import net.minecraft.nbt.NbtElement;
import net.minecraft.nbt.NbtList;
import net.minecraft.nbt.NbtString;
import net.minecraft.nbt.StringNbtReader;
import net.minecraft.server.MinecraftServer;
import net.minecraft.text.Text;
import net.minecraft.util.Formatting;
import net.minecraft.util.WorldSavePath;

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

/**
 * The shared server list (seeded with OP items, incl. the C_A Totem) plus
 * per-player personal deposits. Persisted as JSON in the world folder:
 * {@code <world>/cao-items.json}, so items survive server restarts.
 * Saved on every change and again when the server stops; loaded on start.
 * No datapack needed.
 *
 * <p>1.20.1 has no data components (those arrived in 1.20.5), so stacks use
 * classic NBT ({@code display.Name}/{@code display.Lore} JSON strings,
 * {@code ca_totem} int tag, {@code Unbreakable}, {@code Enchantments} list)
 * and each stack is stored in the JSON file as one SNBT string
 * ({@link ItemStack#writeNbt} / {@link ItemStack#fromNbt}). The file format
 * therefore differs from the 1.21.4 codec JSON and is not interchangeable.
 */
public final class ItemCatalog {
    public record Entry(TakePolicy.Scope scope, UUID owner, ItemStack stack) {}

    public static final int MAX_PER_LIST = 200;

    private final Path file;
    private final List<ItemStack> serverItems = new ArrayList<>();
    private final Map<UUID, List<ItemStack>> personal = new LinkedHashMap<>();
    private boolean loaded;

    public ItemCatalog(MinecraftServer server) {
        this(server.getSavePath(WorldSavePath.ROOT).resolve("cao-items.json"));
    }

    /** Direct-file constructor (also used by the persistence round-trip test). */
    public ItemCatalog(Path file) {
        this.file = file;
    }

    public Path file() {
        return file;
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
                serverItems.clear();
                personal.clear();
            }
        }
        serverItems.addAll(seedOpItems());
        save();
    }

    public synchronized void save() {
        load(); // never overwrite the file with an unloaded (empty/seed) state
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
            // Write to a temp file then move, so a crash mid-save cannot
            // truncate the only copy of the stored items.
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
            // Whole stack (id, Count, tag) as one SNBT string.
            arr.add(s.writeNbt(new NbtCompound()).toString());
        }
        return arr;
    }

    private List<ItemStack> decodeList(JsonArray arr) {
        List<ItemStack> out = new ArrayList<>();
        if (arr == null) return out;
        for (JsonElement el : arr) {
            try {
                ItemStack s = ItemStack.fromNbt(StringNbtReader.parse(el.getAsString()));
                if (!s.isEmpty()) out.add(s);
            } catch (Exception e) {
                // One corrupt entry must not lose the rest of the list.
                CaoItems.LOG.warn("[C_A Items] Item guardado ilegível, ignorado: {}", el, e);
            }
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

    // ---------- Classic-NBT name/lore helpers (no data components in 1.20.1) ----------

    private static NbtCompound display(ItemStack s) {
        NbtCompound tag = s.getOrCreateNbt();
        if (!tag.contains("display", NbtElement.COMPOUND_TYPE)) {
            tag.put("display", new NbtCompound());
        }
        return tag.getCompound("display");
    }

    public static void setName(ItemStack s, Text name) {
        display(s).putString("Name", Text.Serializer.toJson(name));
    }

    public static void setLore(ItemStack s, List<Text> lines) {
        NbtList lore = new NbtList();
        for (Text line : lines) lore.add(NbtString.of(Text.Serializer.toJson(line)));
        display(s).put("Lore", lore);
    }

    public static List<Text> loreLines(ItemStack s) {
        List<Text> out = new ArrayList<>();
        NbtCompound tag = s.getNbt();
        if (tag == null || !tag.contains("display", NbtElement.COMPOUND_TYPE)) return out;
        NbtList lore = tag.getCompound("display").getList("Lore", NbtElement.STRING_TYPE);
        for (int i = 0; i < lore.size(); i++) {
            Text line = Text.Serializer.fromJson(lore.getString(i));
            if (line != null) out.add(line);
        }
        return out;
    }

    // ---------- Seed: OP list, C_A Totem first (same item as the old datapack) ----------

    public static ItemStack caTotem() {
        ItemStack s = new ItemStack(Items.TOTEM_OF_UNDYING);
        setName(s, Text.literal("C_A Totem").formatted(Formatting.GOLD, Formatting.BOLD));
        setLore(s, List.of(
                Text.literal("O totem do Cao Atrevido").formatted(Formatting.YELLOW),
                Text.literal("Segura-o: Resistência + Regeneração").formatted(Formatting.GRAY),
                Text.literal("Se te salvar: poder extra!").formatted(Formatting.GRAY)));
        s.getOrCreateNbt().putInt("ca_totem", 1);
        // 1.20.1 has no glint-override component: a hidden Unbreaking I
        // gives the enchantment glint (HideFlags bit 0 hides the tooltip line).
        s.addEnchantment(Enchantments.UNBREAKING, 1);
        NbtCompound tag = s.getOrCreateNbt();
        tag.putInt("HideFlags", tag.getInt("HideFlags") | 1);
        // No per-stack rarity in 1.20.1 (item rarity, bumped when enchanted).
        return s;
    }

    public static boolean isCaTotem(ItemStack s) {
        if (s.isEmpty() || !s.isOf(Items.TOTEM_OF_UNDYING)) return false;
        NbtCompound tag = s.getNbt();
        return tag != null && tag.getInt("ca_totem") == 1;
    }

    private ItemStack named(Item item, int count, String name) {
        ItemStack s = new ItemStack(item, count);
        setName(s, Text.literal(name).formatted(Formatting.LIGHT_PURPLE, Formatting.BOLD));
        s.getOrCreateNbt().putBoolean("Unbreakable", true);
        // No per-stack rarity in 1.20.1; these are all enchanted anyway.
        return s;
    }

    private void enchant(ItemStack s, Enchantment enchantment, int level) {
        // 1.20.1: Enchantments.X are direct Enchantment objects.
        s.addEnchantment(enchantment, level);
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
