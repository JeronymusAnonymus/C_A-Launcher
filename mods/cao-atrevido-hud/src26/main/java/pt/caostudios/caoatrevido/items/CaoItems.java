package pt.caostudios.caoatrevido.items;

import com.mojang.brigadier.arguments.IntegerArgumentType;
import net.fabricmc.api.ModInitializer;
import net.fabricmc.fabric.api.command.v2.CommandRegistrationCallback;
import net.fabricmc.fabric.api.event.lifecycle.v1.ServerLifecycleEvents;
import net.fabricmc.fabric.api.event.lifecycle.v1.ServerTickEvents;
import net.minecraft.ChatFormatting;
import net.minecraft.commands.Commands;
import net.minecraft.core.particles.ParticleTypes;
import net.minecraft.network.chat.Component;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.server.permissions.Permissions;
import net.minecraft.sounds.SoundEvents;
import net.minecraft.sounds.SoundSource;
import net.minecraft.util.Prediction;
import net.minecraft.world.InteractionHand;
import net.minecraft.world.SimpleMenuProvider;
import net.minecraft.world.effect.MobEffectInstance;
import net.minecraft.world.effect.MobEffects;
import net.minecraft.world.item.ItemStack;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

/**
 * C_A Items — /cao items chest GUI (Minecraft 26.3/26.4, Mojang names).
 * Server OP list (seeded with the C_A Totem, no datapack needed) +
 * personal deposits for normal players. Persisted in
 * {@code <world>/cao-items.json}: loaded when the server starts, saved on
 * every change, on world save and when the server stops — so the stored
 * items survive restarts for the whole world/server.
 *
 * <p>Integration into the HUD mod: either declare this class as a {@code main}
 * entrypoint in fabric.mod.json (recommended; works on dedicated servers too),
 * or call {@link #register()} once from the HUD initializer. Registering twice
 * is a no-op.</p>
 */
public final class CaoItems implements ModInitializer {
    public static final Logger LOG = LoggerFactory.getLogger("cao-items");

    private static boolean registered;
    private static final CaoItems INSTANCE = new CaoItems();

    private ItemCatalog catalog;
    private int tick;
    private final Map<UUID, Integer> totemCount = new HashMap<>();
    private final Map<UUID, Integer> saves = new HashMap<>();

    @Override
    public void onInitialize() {
        register();
    }

    /** Registers commands, lifecycle persistence and totem effects. Idempotent. */
    public static synchronized void register() {
        if (registered) return;
        registered = true;
        INSTANCE.registerAll();
    }

    /** OP = old permission level 2+ (gamemaster commands). */
    public static boolean isOp(ServerPlayer player) {
        return player.permissions().hasPermission(Permissions.COMMANDS_GAMEMASTER);
    }

    private void registerAll() {
        ServerLifecycleEvents.SERVER_STARTED.register(server -> {
            catalog = new ItemCatalog(server);
            catalog.load();
        });
        // Persistence: every add/remove already saves at once (ItemCatalog);
        // also save with the world and when the server stops.
        ServerLifecycleEvents.BEFORE_SAVE.register((server, flush, force) -> {
            if (catalog != null) catalog.save();
        });
        ServerLifecycleEvents.SERVER_STOPPING.register(server -> {
            if (catalog != null) catalog.save();
        });

        CommandRegistrationCallback.EVENT.register((dispatcher, access, env) -> {
            dispatcher.register(Commands.literal("cao")
                    .then(Commands.literal("items")
                            .executes(ctx -> open(ctx.getSource().getPlayerOrException()))
                            .then(Commands.literal("add")
                                    .then(Commands.literal("main-hand-held-item")
                                            .executes(ctx -> add(ctx.getSource().getPlayerOrException())))
                                    .executes(ctx -> add(ctx.getSource().getPlayerOrException())))
                            .then(Commands.literal("list")
                                    .executes(ctx -> list(ctx.getSource().getPlayerOrException())))
                            .then(Commands.literal("remove")
                                    .then(Commands.argument("numero", IntegerArgumentType.integer(1))
                                            .executes(ctx -> remove(ctx.getSource().getPlayerOrException(),
                                                    IntegerArgumentType.getInteger(ctx, "numero"))))))
                    .then(Commands.literal("help").executes(ctx -> {
                        ctx.getSource().sendSuccess(() -> Component.literal(
                                "[C_A Items] /cao items — abrir o baú · "
                                + "/cao items add main-hand-held-item — adicionar o item da mão · "
                                + "/cao items list · /cao items remove <n>").withStyle(ChatFormatting.GOLD), false);
                        return 1;
                    })));
        });

        ServerTickEvents.END_SERVER_TICK.register(this::onTick);
        LOG.info("[C_A Items] Mod carregado — /cao items");
    }

    private ItemCatalog catalogFor(ServerPlayer player) {
        if (catalog == null) {
            catalog = new ItemCatalog(player.level().getServer());
            catalog.load();
        }
        return catalog;
    }

    private int open(ServerPlayer player) {
        ItemCatalog cat = catalogFor(player);
        player.openMenu(new SimpleMenuProvider(
                (containerId, inv, p) -> new ItemsMenu(containerId, inv, cat, player),
                Component.literal("⚑ C_A Items").withStyle(ChatFormatting.GOLD, ChatFormatting.BOLD)));
        return 1;
    }

    private int add(ServerPlayer player) {
        ItemCatalog cat = catalogFor(player);
        ItemStack hand = player.getMainHandItem();
        if (hand.isEmpty()) {
            player.sendSystemMessage(Component.literal("[C_A Items] Segura um item na mão principal primeiro.")
                    .withStyle(ChatFormatting.RED), false);
            return 0;
        }
        boolean isOp = isOp(player);
        if (!cat.add(isOp, player.getUUID(), hand)) {
            player.sendSystemMessage(Component.literal("[C_A Items] Lista cheia (máx. " + ItemCatalog.MAX_PER_LIST + ").")
                    .withStyle(ChatFormatting.RED), false);
            return 0;
        }
        if (isOp) {
            player.sendSystemMessage(Component.literal("[C_A Items] Adicionado à lista do servidor (OP): ")
                    .append(hand.getHoverName()).withStyle(ChatFormatting.GREEN), false);
        } else {
            // Personal deposit consumes the held stack: withdraw later returns it, never duplicates.
            player.setItemInHand(InteractionHand.MAIN_HAND, ItemStack.EMPTY);
            player.sendSystemMessage(Component.literal("[C_A Items] Depositado na tua lista pessoal. "
                    + "Levanta em /cao items.").withStyle(ChatFormatting.GREEN), false);
        }
        return 1;
    }

    private int list(ServerPlayer player) {
        var entries = catalogFor(player).visibleTo(player.getUUID());
        player.sendSystemMessage(Component.literal("[C_A Items] " + entries.size() + " itens:").withStyle(ChatFormatting.GOLD), false);
        for (int i = 0; i < entries.size(); i++) {
            var e = entries.get(i);
            player.sendSystemMessage(Component.literal((i + 1) + ". ")
                    .append(e.stack().getHoverName())
                    .append(Component.literal(e.scope() == TakePolicy.Scope.SERVER ? " (servidor/OP)" : " (teu depósito)"))
                    .withStyle(ChatFormatting.GRAY), false);
        }
        return 1;
    }

    private int remove(ServerPlayer player, int numero) {
        ItemCatalog cat = catalogFor(player);
        var entries = cat.visibleTo(player.getUUID());
        if (numero < 1 || numero > entries.size()) {
            player.sendSystemMessage(Component.literal("[C_A Items] Número inválido. Vê /cao items list")
                    .withStyle(ChatFormatting.RED), false);
            return 0;
        }
        var entry = entries.get(numero - 1);
        boolean own = entry.owner() != null && entry.owner().equals(player.getUUID());
        if (!TakePolicy.canRemove(isOp(player), entry.scope(), own)) {
            player.sendSystemMessage(Component.literal("[C_A Items] Não podes remover este item.")
                    .withStyle(ChatFormatting.RED), false);
            return 0;
        }
        cat.remove(entry);
        if (entry.scope() == TakePolicy.Scope.PERSONAL
                && !player.getInventory().add(entry.stack().copy())) {
            player.drop(entry.stack().copy(), false, Prediction.SERVER_ONLY);
        }
        player.sendSystemMessage(Component.literal("[C_A Items] Removido.").withStyle(ChatFormatting.YELLOW), false);
        return 1;
    }

    // ---------- C_A Totem effects (replaces the old datapack) ----------

    private void onTick(MinecraftServer server) {
        tick++;
        for (ServerPlayer player : server.getPlayerList().getPlayers()) {
            int count = countCaTotems(player);
            int before = totemCount.getOrDefault(player.getUUID(), count);
            // Totem popped: one C_A Totem vanished while the player survived on low health.
            if (count < before && player.isAlive() && player.getHealth() <= 2.0f) {
                onTotemPop(player);
            }
            totemCount.put(player.getUUID(), count);

            if (tick % 20 == 0 && (ItemCatalog.isCaTotem(player.getMainHandItem())
                    || ItemCatalog.isCaTotem(player.getOffhandItem()))) {
                player.addEffect(new MobEffectInstance(MobEffects.RESISTANCE, 60, 0, true, false));
                player.addEffect(new MobEffectInstance(MobEffects.REGENERATION, 60, 0, true, false));
                player.level().sendParticles(ParticleTypes.END_ROD,
                        player.getX(), player.getY() + 1, player.getZ(), 6, 0.4, 0.6, 0.4, 0.02);
            }
        }
    }

    private int countCaTotems(ServerPlayer player) {
        int n = 0;
        for (ItemStack s : player.getInventory().getNonEquipmentItems()) {
            if (ItemCatalog.isCaTotem(s)) n += s.getCount();
        }
        ItemStack offhand = player.getOffhandItem();
        if (ItemCatalog.isCaTotem(offhand)) n += offhand.getCount();
        return n;
    }

    private void onTotemPop(ServerPlayer player) {
        int total = saves.merge(player.getUUID(), 1, Integer::sum);
        player.addEffect(new MobEffectInstance(MobEffects.ABSORPTION, 600, 2));
        player.addEffect(new MobEffectInstance(MobEffects.STRENGTH, 300, 1));
        player.addEffect(new MobEffectInstance(MobEffects.SPEED, 300, 1));
        player.addEffect(new MobEffectInstance(MobEffects.FIRE_RESISTANCE, 600, 0));
        player.level().sendParticles(ParticleTypes.TOTEM_OF_UNDYING,
                player.getX(), player.getY() + 1, player.getZ(), 80, 0.6, 0.8, 0.6, 0.3);
        player.level().playSound(null, player.blockPosition(),
                SoundEvents.TOTEM_USE, SoundSource.PLAYERS, 1.0f, 1.0f);
        player.sendSystemMessage(Component.literal("C_A TOTEM!").withStyle(ChatFormatting.GOLD, ChatFormatting.BOLD), true);
        player.sendSystemMessage(Component.literal("[C_A Totem] O Cao Atrevido salvou-te! (" + total + " vez(es))")
                .withStyle(ChatFormatting.YELLOW), false);
    }
}
