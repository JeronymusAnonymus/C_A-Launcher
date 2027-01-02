package pt.caostudios.caoatrevido.items;

import net.minecraft.Bootstrap;
import net.minecraft.item.ItemStack;
import net.minecraft.item.Items;
import net.minecraft.nbt.NbtCompound;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.UUID;

/** Persistence round-trip + TakePolicy for the 1.16.5 variant. Java 8. */
public class TestRoundTrip1165 {
    static int passed = 0;
    static void check(boolean c, String name) {
        if (!c) throw new AssertionError("FALHOU: " + name);
        passed++;
        System.out.println("OK " + name);
    }

    public static void main(String[] args) throws Exception {
        // TakePolicy (13 checks, same as other variants)
        check(TakePolicy.decide(true, TakePolicy.Scope.SERVER, false) == TakePolicy.Decision.COPY, "OP copia item do servidor");
        check(TakePolicy.decide(true, TakePolicy.Scope.PERSONAL, false) == TakePolicy.Decision.COPY, "OP copia deposito alheio");
        check(TakePolicy.decide(false, TakePolicy.Scope.SERVER, false) == TakePolicy.Decision.DENY, "jogador nao tira OP");
        check(TakePolicy.decide(false, TakePolicy.Scope.PERSONAL, true) == TakePolicy.Decision.WITHDRAW, "dono levanta deposito");
        check(TakePolicy.decide(false, TakePolicy.Scope.PERSONAL, false) == TakePolicy.Decision.DENY, "jogador nao levanta deposito alheio");
        check(TakePolicy.canRemove(true, TakePolicy.Scope.SERVER, false), "OP remove do servidor");
        check(!TakePolicy.canRemove(false, TakePolicy.Scope.SERVER, false), "jogador nao remove do servidor");
        check(TakePolicy.canRemove(false, TakePolicy.Scope.PERSONAL, true), "dono remove deposito");
        check(TakePolicy.pageCount(0) == 1, "0 itens = 1 pagina");
        check(TakePolicy.pageCount(45) == 1, "45 itens = 1 pagina");
        check(TakePolicy.pageCount(46) == 2, "46 itens = 2 paginas");
        check(TakePolicy.clampPage(9, 46) == 1, "pagina limitada");
        check(TakePolicy.clampPage(-3, 46) == 0, "pagina minima 0");

        Bootstrap.initialize();

        ItemStack totem = ItemCatalog.caTotem();
        check(ItemCatalog.isCaTotem(totem), "isCaTotem(totem seed)");
        check(!ItemCatalog.isCaTotem(new ItemStack(Items.TOTEM_OF_UNDYING)), "totem vanilla nao e C_A Totem");
        check(ItemCatalog.loreLines(totem).size() == 3, "lore do totem = 3 linhas");

        Path dir = Files.createTempDirectory("cao-items-1165");
        Path file = dir.resolve("cao-items.json");
        UUID uuid = UUID.randomUUID();
        UUID other = UUID.randomUUID();

        // First start: seed 12 OP items, file created atomically (no .tmp left)
        ItemCatalog cat = new ItemCatalog(file);
        List<ItemCatalog.Entry> seed = cat.visibleTo(uuid);
        check(seed.size() == 12, "seed = 12 itens OP (foi " + seed.size() + ")");
        check(ItemCatalog.isCaTotem(seed.get(0).stack()), "seed[0] e o C_A Totem");
        check(seed.get(1).stack().getItem() == Items.NETHERITE_SWORD, "seed[1] espada netherite");
        String swordSnbt = seed.get(1).stack().writeNbt(new NbtCompound()).toString();
        System.out.println("sword=" + swordSnbt);
        check(swordSnbt.contains("sharpness") && swordSnbt.contains("10"), "espada sharpness 10 no SNBT");
        check(swordSnbt.contains("Unbreakable"), "espada Unbreakable no SNBT");
        check(Files.exists(file), "cao-items.json criado");
        check(!Files.exists(dir.resolve("cao-items.json.tmp")), "sem .tmp depois da escrita atomica");

        // Personal deposit + OP add
        check(cat.add(false, uuid, new ItemStack(Items.ENCHANTED_GOLDEN_APPLE, 64)), "deposito pessoal aceite");
        check(cat.add(true, uuid, new ItemStack(Items.DIAMOND, 3)), "OP adiciona a lista do servidor");
        check(cat.visibleTo(uuid).size() == 14, "dono ve 12+1 servidor +1 pessoal = 14");
        check(cat.visibleTo(other).size() == 13, "outro jogador nao ve deposito alheio (13)");

        // Restart: new catalog over same file
        ItemCatalog cat2 = new ItemCatalog(file);
        List<ItemCatalog.Entry> back = cat2.visibleTo(uuid);
        check(back.size() == 14, "round-trip apos reinicio = 14 itens");
        check(ItemCatalog.isCaTotem(back.get(0).stack()), "round-trip totem continua C_A Totem");
        String backSword = back.get(1).stack().writeNbt(new NbtCompound()).toString();
        check(backSword.contains("sharpness") && backSword.contains("Unbreakable"),
                "round-trip espada mantem encantamento+Unbreakable");
        ItemCatalog.Entry deposit = back.get(13);
        check(deposit.scope() == TakePolicy.Scope.PERSONAL
                && deposit.stack().getItem() == Items.ENCHANTED_GOLDEN_APPLE
                && deposit.stack().getCount() == 64, "round-trip deposito pessoal 64x maca encantada");
        check(cat2.visibleTo(other).size() == 13, "round-trip isolamento de deposito mantido");

        // Remove personal (withdraw path) persists
        cat2.remove(deposit);
        ItemCatalog cat3 = new ItemCatalog(file);
        check(cat3.visibleTo(uuid).size() == 13, "remocao de deposito persiste (13)");

        // Corrupt entry tolerance: one bad SNBT string must not lose the rest
        String json = new String(Files.readAllBytes(file), StandardCharsets.UTF_8);
        String broken = json.replaceFirst("\"\\{id:", "\"{id_quebrado:");
        Files.write(file, broken.getBytes(StandardCharsets.UTF_8));
        ItemCatalog cat4 = new ItemCatalog(file);
        check(cat4.visibleTo(uuid).size() == 12, "entrada corrupta ignorada, resto carrega (12)");

        System.out.println(passed + "/" + passed + " testes OK (1.16.5)");
    }
}
