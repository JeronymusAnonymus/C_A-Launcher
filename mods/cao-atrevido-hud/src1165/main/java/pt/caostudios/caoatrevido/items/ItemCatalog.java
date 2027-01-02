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
import net.minecraft.nbt.NbtList;
import net.minecraft.nbt.NbtString;
import net.minecraft.nbt.StringNbtReader;
import net.minecraft.server.MinecraftServer;
import net.minecraft.text.LiteralText;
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
import java.util.Arrays;
import java.util.Collections;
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
 * <p>Minecraft 1.16.5 variant (Java 8, Yarn 1.16.5+build.10): classic NBT
 * ({@code display.Name}/{@code display.Lore} JSON strings, {@code ca_totem}
 * int tag, {@code Unbreakable}, {@code Enchantments} list) and each stack is
 * stored in the JSON file as one SNBT string
 * ({@link ItemStack#writeNbt} / {@link ItemStack#fromNbt}) — same file shape
 * as the 1.20.1 variant. Differences from 1.20.1: {@code getTag()}/
 * {@code getOrCreateTag()} (not getNbt), {@code new LiteralText(...)} (no
 * Text.literal), NBT type ids as raw ints (10=compound, 8=string; there is
 * no NbtElement.COMPOUND_TYPE constant in 1.16.5), old Gson
 * ({@code new JsonParser().parse(...)}; MC 1.16.5 ships Gson 2.8.0) and
 * Java 8 language level (no records/var/List.of/Files.readString).
 */
public final class ItemCatalog {
    /** One visible entry (Java 8 stand-in for the record used in newer variants). */
    public static final class Entry {
        private final TakePolicy.Scope scope;
        private final UUID owner;
        private final ItemStack stack;

        public Entry(TakePolicy.Scope scope, UUID owner, ItemStack stack) {
            this.scope = scope;
            this.owner = owner;
            this.stack = stack;
        }

        public TakePolicy.Scope scope() { return scope; }
        public UUID owner() { return owner; }
        public ItemStack stack() { return stack; }
    }

    public static final int MAX_PER_LIST = 200;

    private final Path file;
    private final List<ItemStack> serverItems = new ArrayList<ItemStack>();
    private final Map<UUID, List<ItemStack>> personal = new LinkedHashMap<UUID, List<ItemStack>>();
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
                String text = new String(Files.readAllBytes(f), StandardCharsets.UTF_8);
                JsonObject root = new JsonParser().parse(text).getAsJsonObject();
                serverItems.addAll(decodeList(root.getAsJsonArray("server")));
                JsonObject per = root.has("personal") ? root.getAsJsonObject("personal") : new JsonObject();
                for (Map.Entry<String, JsonElement> e : per.entrySet()) {
                    try {
                        personal.put(UUID.fromString(e.getKey()), decodeList(e.getValue().getAsJsonArray()));
                    } catch (IllegalArgumentException ignored) {
                        // skip malformed uuid keys
                    }
                }
                CaoItems.LOG.info("[C_A Items] Lista carregada: {} do servidor.", Integer.valueOf(serverItems.size()));
                return;
            } catch (Exception e) {
                CaoItems.LOG.error("[C_A Items] Falha a ler " + f + " — a usar lista OP inicial.", e);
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
        for (Map.Entry<UUID, List<ItemStack>> e : personal.entrySet()) {
            if (!e.getValue().isEmpty()) per.add(e.getKey().toString(), encodeList(e.getValue()));
        }
        root.add("personal", per);
        try {
            Files.createDirectories(file().getParent());
            Gson gson = new GsonBuilder().setPrettyPrinting().create();
            // Write to a temp file then move, so a crash mid-save cannot
            // truncate the only copy of the stored items.
            Path tmp = file().resolveSibling(file().getFileName() + ".tmp");
            Files.write(tmp, gson.toJson(root).getBytes(StandardCharsets.UTF_8));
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
        List<ItemStack> out = new ArrayList<ItemStack>();
        if (arr == null) return out;
        for (JsonElement el : arr) {
            try {
                ItemStack s = ItemStack.fromNbt(StringNbtReader.parse(el.getAsString()));
                if (!s.isEmpty()) out.add(s);
            } catch (Exception e) {
                // One corrupt entry must not lose the rest of the list.
                CaoItems.LOG.warn("[C_A Items] Item guardado ilegível, ignorado: " + el, e);
            }
        }
        return out;
    }

    /** Entries visible to a player: server list first, then their own deposits. */
    public synchronized List<Entry> visibleTo(UUID player) {
        load();
        List<Entry> out = new ArrayList<Entry>();
        for (ItemStack s : serverItems) out.add(new Entry(TakePolicy.Scope.SERVER, null, s));
        List<ItemStack> mine = personal.get(player);
        if (mine != null) {
            for (ItemStack s : mine) out.add(new Entry(TakePolicy.Scope.PERSONAL, player, s));
        }
        return out;
    }

    /** @return true if added. OP adds go to the server list; players deposit personally. */
    public synchronized boolean add(boolean isOp, UUID player, ItemStack stack) {
        load();
        List<ItemStack> target;
        if (isOp) {
            target = serverItems;
        } else {
            target = personal.get(player);
            if (target == null) {
                target = new ArrayList<ItemStack>();
                personal.put(player, target);
            }
        }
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

    // ---------- Classic-NBT name/lore helpers ----------

    private static NbtCompound display(ItemStack s) {
        NbtCompound tag = s.getOrCreateTag();
        if (!tag.contains("display", 10)) { // 10 = compound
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
        List<Text> out = new ArrayList<Text>();
        NbtCompound tag = s.getTag();
        if (tag == null || !tag.contains("display", 10)) return out;
        NbtList lore = tag.getCompound("display").getList("Lore", 8); // 8 = string
        for (int i = 0; i < lore.size(); i++) {
            Text line = Text.Serializer.fromJson(lore.getString(i));
            if (line != null) out.add(line);
        }
        return out;
    }

    // ---------- Seed: OP list, C_A Totem first (same item as the old datapack) ----------

    public static ItemStack caTotem() {
        ItemStack s = new ItemStack(Items.TOTEM_OF_UNDYING);
        setName(s, new LiteralText("C_A Totem").formatted(Formatting.GOLD, Formatting.BOLD));
        setLore(s, Arrays.<Text>asList(
                new LiteralText("O totem do Cao Atrevido").formatted(Formatting.YELLOW),
                new LiteralText("Segura-o: Resistência + Regeneração").formatted(Formatting.GRAY),
                new LiteralText("Se te salvar: poder extra!").formatted(Formatting.GRAY)));
        s.getOrCreateTag().putInt("ca_totem", 1);
        // No glint-override in classic NBT: a hidden Unbreaking I gives the
        // enchantment glint (HideFlags bit 0 hides the tooltip line).
        s.addEnchantment(Enchantments.UNBREAKING, 1);
        NbtCompound tag = s.getOrCreateTag();
        tag.putInt("HideFlags", tag.getInt("HideFlags") | 1);
        return s;
    }

    public static boolean isCaTotem(ItemStack s) {
        if (s.isEmpty() || s.getItem() != Items.TOTEM_OF_UNDYING) return false;
        NbtCompound tag = s.getTag();
        return tag != null && tag.getInt("ca_totem") == 1;
    }

    private ItemStack named(Item item, int count, String name) {
        ItemStack s = new ItemStack(item, count);
        setName(s, new LiteralText(name).formatted(Formatting.LIGHT_PURPLE, Formatting.BOLD));
        s.getOrCreateTag().putBoolean("Unbreakable", true);
        return s;
    }

    private void enchant(ItemStack s, Enchantment enchantment, int level) {
        s.addEnchantment(enchantment, level);
    }

    private List<ItemStack> seedOpItems() {
        List<ItemStack> out = new ArrayList<ItemStack>();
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
        return Collections.unmodifiableList(out);
    }
}
