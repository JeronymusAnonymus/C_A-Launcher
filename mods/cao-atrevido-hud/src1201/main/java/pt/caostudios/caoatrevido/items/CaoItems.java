package pt.caostudios.caoatrevido.items;

import com.mojang.brigadier.arguments.IntegerArgumentType;
import net.fabricmc.api.ModInitializer;
import net.fabricmc.fabric.api.command.v2.CommandRegistrationCallback;
import net.fabricmc.fabric.api.event.lifecycle.v1.ServerLifecycleEvents;
import net.fabricmc.fabric.api.event.lifecycle.v1.ServerTickEvents;
import net.minecraft.entity.effect.StatusEffectInstance;
import net.minecraft.entity.effect.StatusEffects;
import net.minecraft.item.ItemStack;
import net.minecraft.particle.ParticleTypes;
import net.minecraft.screen.SimpleNamedScreenHandlerFactory;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.command.CommandManager;
import net.minecraft.server.network.ServerPlayerEntity;
import net.minecraft.sound.SoundCategory;
import net.minecraft.sound.SoundEvents;
import net.minecraft.text.Text;
import net.minecraft.util.Formatting;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

/**
 * C_A Items — /cao items chest GUI (Minecraft 1.20.1 variant, integrated
 * into the C_A HUD mod; entry point {@code pt.caostudios.caoatrevido.items.CaoItems}).
 * Server OP list (seeded with the C_A Totem, no datapack needed) +
 * personal deposits for normal players. Stored items persist in
 * {@code <world>/cao-items.json} across server restarts: loaded when the
 * server starts, saved on every change and when the server stops.
 */
public final class CaoItems implements ModInitializer {
    public static final Logger LOG = LoggerFactory.getLogger("cao-items");

    private ItemCatalog catalog;
    private int tick;
    private final Map<UUID, Integer> totemCount = new HashMap<>();
    private final Map<UUID, Integer> saves = new HashMap<>();

    @Override
    public void onInitialize() {
        ServerLifecycleEvents.SERVER_STARTED.register(server -> {
            catalog = new ItemCatalog(server);
            catalog.load();
        });
        ServerLifecycleEvents.SERVER_STOPPING.register(server -> {
            if (catalog != null) catalog.save();
        });
        ServerLifecycleEvents.SERVER_STOPPED.register(server -> {
            if (catalog != null) catalog.save();
            // Drop the reference so the next world (integrated server)
            // loads its own <world>/cao-items.json instead of reusing this one.
            catalog = null;
            totemCount.clear();
            saves.clear();
        });

        CommandRegistrationCallback.EVENT.register((dispatcher, access, env) -> {
            dispatcher.register(CommandManager.literal("cao")
                    .then(CommandManager.literal("items")
                            .executes(ctx -> open(ctx.getSource().getPlayerOrThrow()))
                            .then(CommandManager.literal("add")
                                    .then(CommandManager.literal("main-hand-held-item")
                                            .executes(ctx -> add(ctx.getSource().getPlayerOrThrow())))
                                    .executes(ctx -> add(ctx.getSource().getPlayerOrThrow())))
                            .then(CommandManager.literal("list")
                                    .executes(ctx -> list(ctx.getSource().getPlayerOrThrow())))
                            .then(CommandManager.literal("remove")
                                    .then(CommandManager.argument("numero", IntegerArgumentType.integer(1))
                                            .executes(ctx -> remove(ctx.getSource().getPlayerOrThrow(),
                                                    IntegerArgumentType.getInteger(ctx, "numero"))))))
                    .then(CommandManager.literal("help").executes(ctx -> {
                        ctx.getSource().sendFeedback(() -> Text.literal(
                                "[C_A Items] /cao items — abrir o baú · "
                                + "/cao items add main-hand-held-item — adicionar o item da mão · "
                                + "/cao items list · /cao items remove <n>").formatted(Formatting.GOLD), false);
                        return 1;
                    })));
        });

        ServerTickEvents.END_SERVER_TICK.register(this::onTick);
        LOG.info("[C_A Items] Mod carregado — /cao items");
    }

    private ItemCatalog catalog(ServerPlayerEntity player) {
        if (catalog == null) {
            catalog = new ItemCatalog(player.getServer());
            catalog.load();
        }
        return catalog;
    }

    private int open(ServerPlayerEntity player) {
        ItemCatalog cat = catalog(player);
        player.openHandledScreen(new SimpleNamedScreenHandlerFactory(
                (syncId, inv, p) -> new ItemsScreenHandler(syncId, inv, cat, player),
                Text.literal("⚑ C_A Items").formatted(Formatting.GOLD, Formatting.BOLD)));
        return 1;
    }

    private int add(ServerPlayerEntity player) {
        ItemCatalog cat = catalog(player);
        ItemStack hand = player.getMainHandStack();
        if (hand.isEmpty()) {
            player.sendMessage(Text.literal("[C_A Items] Segura um item na mão principal primeiro.")
                    .formatted(Formatting.RED), false);
            return 0;
        }
        boolean isOp = player.hasPermissionLevel(2);
        if (!cat.add(isOp, player.getUuid(), hand)) {
            player.sendMessage(Text.literal("[C_A Items] Lista cheia (máx. " + ItemCatalog.MAX_PER_LIST + ").")
                    .formatted(Formatting.RED), false);
            return 0;
        }
        if (isOp) {
            player.sendMessage(Text.literal("[C_A Items] Adicionado à lista do servidor (OP): ")
                    .append(hand.getName()).formatted(Formatting.GREEN), false);
        } else {
            // Personal deposit consumes the held stack: withdraw later returns it, never duplicates.
            player.setStackInHand(net.minecraft.util.Hand.MAIN_HAND, ItemStack.EMPTY);
            player.sendMessage(Text.literal("[C_A Items] Depositado na tua lista pessoal. "
                    + "Levanta em /cao items.").formatted(Formatting.GREEN), false);
        }
        return 1;
    }

    private int list(ServerPlayerEntity player) {
        var entries = catalog(player).visibleTo(player.getUuid());
        player.sendMessage(Text.literal("[C_A Items] " + entries.size() + " itens:").formatted(Formatting.GOLD), false);
        for (int i = 0; i < entries.size(); i++) {
            var e = entries.get(i);
            player.sendMessage(Text.literal((i + 1) + ". ")
                    .append(e.stack().getName())
                    .append(Text.literal(e.scope() == TakePolicy.Scope.SERVER ? " (servidor/OP)" : " (teu depósito)"))
                    .formatted(Formatting.GRAY), false);
        }
        return 1;
    }

    private int remove(ServerPlayerEntity player, int numero) {
        ItemCatalog cat = catalog(player);
        var entries = cat.visibleTo(player.getUuid());
        if (numero < 1 || numero > entries.size()) {
            player.sendMessage(Text.literal("[C_A Items] Número inválido. Vê /cao items list")
                    .formatted(Formatting.RED), false);
            return 0;
        }
        var entry = entries.get(numero - 1);
        boolean own = entry.owner() != null && entry.owner().equals(player.getUuid());
        if (!TakePolicy.canRemove(player.hasPermissionLevel(2), entry.scope(), own)) {
            player.sendMessage(Text.literal("[C_A Items] Não podes remover este item.")
                    .formatted(Formatting.RED), false);
            return 0;
        }
        cat.remove(entry);
        if (entry.scope() == TakePolicy.Scope.PERSONAL
                && !player.giveItemStack(entry.stack().copy())) {
            player.dropItem(entry.stack().copy(), false);
        }
        player.sendMessage(Text.literal("[C_A Items] Removido.").formatted(Formatting.YELLOW), false);
        return 1;
    }

    // ---------- C_A Totem effects (replaces the old datapack) ----------

    private void onTick(MinecraftServer server) {
        tick++;
        for (ServerPlayerEntity player : server.getPlayerManager().getPlayerList()) {
            int count = countCaTotems(player);
            int before = totemCount.getOrDefault(player.getUuid(), count);
            // Totem popped: one C_A Totem vanished while the player survived on low health.
            if (count < before && player.isAlive() && player.getHealth() <= 2.0f) {
                onTotemPop(player);
            }
            totemCount.put(player.getUuid(), count);

            if (tick % 20 == 0 && (ItemCatalog.isCaTotem(player.getMainHandStack())
                    || ItemCatalog.isCaTotem(player.getOffHandStack()))) {
                player.addStatusEffect(new StatusEffectInstance(StatusEffects.RESISTANCE, 60, 0, true, false));
                player.addStatusEffect(new StatusEffectInstance(StatusEffects.REGENERATION, 60, 0, true, false));
                player.getServerWorld().spawnParticles(ParticleTypes.END_ROD,
                        player.getX(), player.getY() + 1, player.getZ(), 6, 0.4, 0.6, 0.4, 0.02);
            }
        }
    }

    private int countCaTotems(ServerPlayerEntity player) {
        int n = 0;
        for (ItemStack s : player.getInventory().main) if (ItemCatalog.isCaTotem(s)) n += s.getCount();
        for (ItemStack s : player.getInventory().offHand) if (ItemCatalog.isCaTotem(s)) n += s.getCount();
        return n;
    }

    private void onTotemPop(ServerPlayerEntity player) {
        int total = saves.merge(player.getUuid(), 1, Integer::sum);
        player.addStatusEffect(new StatusEffectInstance(StatusEffects.ABSORPTION, 600, 2));
        player.addStatusEffect(new StatusEffectInstance(StatusEffects.STRENGTH, 300, 1));
        player.addStatusEffect(new StatusEffectInstance(StatusEffects.SPEED, 300, 1));
        player.addStatusEffect(new StatusEffectInstance(StatusEffects.FIRE_RESISTANCE, 600, 0));
        player.getServerWorld().spawnParticles(ParticleTypes.TOTEM_OF_UNDYING,
                player.getX(), player.getY() + 1, player.getZ(), 80, 0.6, 0.8, 0.6, 0.3);
        player.getWorld().playSound(null, player.getBlockPos(),
                SoundEvents.ITEM_TOTEM_USE, SoundCategory.PLAYERS, 1.0f, 1.0f);
        player.sendMessage(Text.literal("C_A TOTEM!").formatted(Formatting.GOLD, Formatting.BOLD), true);
        player.sendMessage(Text.literal("[C_A Totem] O Cao Atrevido salvou-te! (" + total + " vez(es))")
                .formatted(Formatting.YELLOW), false);
    }
}
