package pt.caostudios.caoatrevido;

import net.fabricmc.api.ClientModInitializer;
import net.fabricmc.fabric.api.client.command.v2.ClientCommandRegistrationCallback;
import net.fabricmc.fabric.api.client.command.v2.ClientCommands;
import net.fabricmc.fabric.api.client.event.lifecycle.v1.ClientTickEvents;
import net.fabricmc.fabric.api.client.keymapping.v1.KeyMappingHelper;
import net.fabricmc.fabric.api.client.rendering.v1.hud.HudElementRegistry;
import net.fabricmc.fabric.api.client.screen.v1.ScreenEvents;
import net.fabricmc.fabric.api.client.screen.v1.Screens;
import net.fabricmc.loader.api.FabricLoader;
import net.minecraft.client.KeyMapping;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.gui.components.Button;
import net.minecraft.client.gui.screens.TitleScreen;
import net.minecraft.network.chat.Component;
import net.minecraft.resources.Identifier;
import net.minecraft.world.entity.EquipmentSlot;
import net.minecraft.world.item.ItemStack;
import com.mojang.blaze3d.platform.InputConstants;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.List;
import java.util.Locale;

/**
 * Cao_Atrevido HUD 1.5 — mod in-game exclusivo C_A Studios (Fabric 26.x).
 *
 * Novidades 1.5 (pedido do Miguel, 27 Dez 2026: "melhora e adiciona
 * novas cenas"): F8 muda o modo do HUD (Completo/Compacto/Só FPS),
 * F9 copia as coordenadas, bússola no topo, velocidade, relógio do
 * jogo + dimensão, tempo de sessão, vida/armadura, aviso de
 * durabilidade baixa, CPS esquerdo/direito, keystrokes com moldura
 * (LMB/RMB largos + ESPAÇO) e moldura vermelha com vida baixa.
 * Teclas: F6 HUD, F7 ecrã C_A, F8 modo, F9 copiar XYZ, C zoom, V sprint.
 */
public class CaoAtrevidoHud implements ClientModInitializer {
    public static boolean hudVisible = true;
    public static boolean toggleSprint = false;
    public static volatile boolean zooming = false;
    public static boolean titleEnabled = true;
    public static boolean bypassTitleOnce = false;
    /** 0 = completo, 1 = compacto, 2 = só FPS. F8 alterna. */
    public static int hudMode = 0;
    private static KeyMapping zoomKey, sprintKey, hudKey, titleKey, modeKey, copyKey;
    private static final Deque<Long> clicks = new ArrayDeque<>();
    private static final Deque<Long> clicksRight = new ArrayDeque<>();
    private static boolean wasAttackPressed = false;
    private static boolean wasUsePressed = false;
    private static double prevX = Double.NaN, prevZ = Double.NaN, speed = 0;
    private static long sessionStart = 0;
    private static int stopCountdown = -1; // /stopandexit: ticks ate fechar

    @Override
    public void onInitializeClient() {
        loadConfig();
        KeyMapping.Category category = KeyMapping.Category.register(
            Identifier.fromNamespaceAndPath("cao_atrevido_hud", "category"));
        zoomKey = KeyMappingHelper.registerKeyMapping(new KeyMapping(
            "key.cao_atrevido_hud.zoom", InputConstants.Type.KEYBOARD, InputConstants.KEY_C, category));
        sprintKey = KeyMappingHelper.registerKeyMapping(new KeyMapping(
            "key.cao_atrevido_hud.toggle_sprint", InputConstants.Type.KEYBOARD, InputConstants.KEY_V, category));
        hudKey = KeyMappingHelper.registerKeyMapping(new KeyMapping(
            "key.cao_atrevido_hud.toggle_hud", InputConstants.Type.KEYBOARD, InputConstants.KEY_F6, category));
        titleKey = KeyMappingHelper.registerKeyMapping(new KeyMapping(
            "key.cao_atrevido_hud.title_screen", InputConstants.Type.KEYBOARD, InputConstants.KEY_F7, category));
        modeKey = KeyMappingHelper.registerKeyMapping(new KeyMapping(
            "key.cao_atrevido_hud.hud_mode", InputConstants.Type.KEYBOARD, InputConstants.KEY_F8, category));
        copyKey = KeyMappingHelper.registerKeyMapping(new KeyMapping(
            "key.cao_atrevido_hud.copy_coords", InputConstants.Type.KEYBOARD, InputConstants.KEY_F9, category));

        // /stopandexit (pedido do Miguel): desliga o servidor e fecha o
        // Minecraft. Multiplayer: envia /stop (so desliga se tiveres OP;
        // sem OP o servidor recusa e o jogo fecha na mesma). Singleplayer:
        // o servidor integrado guarda e desliga ao fechar.
        ClientCommandRegistrationCallback.EVENT.register((dispatcher, registryAccess) ->
            dispatcher.register(ClientCommands.literal("stopandexit")
                .executes(ctx -> { stopAndExit(Minecraft.getInstance()); return 1; })));

        ScreenEvents.AFTER_INIT.register((client, screen, scaledWidth, scaledHeight) -> {
            if (screen instanceof TitleScreen) {
                Screens.getWidgets(screen).add(Button.builder(
                    Component.literal("★ Ecrã C_A (F7)"),
                    b -> client.gui.setScreen(new CaTitleScreen()))
                    .bounds(10, scaledHeight - 32, 132, 22).build());
            }
        });

        ClientTickEvents.END_CLIENT_TICK.register(client -> {
            if (stopCountdown > 0 && --stopCountdown == 0) client.stop();
            zooming = zoomKey.isDown();
            while (sprintKey.consumeClick()) {
                toggleSprint = !toggleSprint;
                saveConfig();
                if (client.player != null) client.player.sendSystemMessage(
                    Component.literal("§6[Cao_Atrevido] §fToggle Sprint: " + (toggleSprint ? "§aON" : "§cOFF")));
            }
            while (hudKey.consumeClick()) { hudVisible = !hudVisible; saveConfig(); }
            while (modeKey.consumeClick()) {
                hudMode = (hudMode + 1) % 3;
                hudVisible = true;
                saveConfig();
                if (client.player != null) client.player.sendSystemMessage(Component.literal(
                    "§6[Cao_Atrevido] §fHUD: " + modeName()));
            }
            while (copyKey.consumeClick()) {
                if (client.player != null) {
                    var p = client.player;
                    String coords = String.format(Locale.ROOT, "XYZ: %.1f / %.1f / %.1f (%s)",
                        p.getX(), p.getY(), p.getZ(), biomeName(client));
                    client.keyboardHandler.setClipboard(coords);
                    p.sendSystemMessage(Component.literal(
                        "§6[Cao_Atrevido] §fCoordenadas copiadas: §e" + coords));
                }
            }
            while (titleKey.consumeClick()) {
                if (client.gui.screen() instanceof CaTitleScreen) openClassicTitle(client);
                else if (client.gui.screen() instanceof TitleScreen) client.gui.setScreen(new CaTitleScreen());
            }
            if (client.player != null && toggleSprint
                    && client.options.keyUp.isDown() && !client.player.isShiftKeyDown()) {
                client.player.setSprinting(true);
            }
            // velocidade horizontal (m/s), suavizada; teleporte nao conta
            if (client.player != null) {
                if (sessionStart == 0) sessionStart = System.currentTimeMillis();
                double x = client.player.getX(), z = client.player.getZ();
                if (!Double.isNaN(prevX)) {
                    double d = Math.hypot(x - prevX, z - prevZ);
                    double inst = d > 10 ? 0 : d * 20.0;
                    speed = speed * 0.7 + inst * 0.3;
                }
                prevX = x; prevZ = z;
            } else {
                sessionStart = 0; prevX = Double.NaN; speed = 0;
            }
            boolean attack = client.options.keyAttack.isDown();
            if (attack && !wasAttackPressed) clicks.addLast(System.currentTimeMillis());
            wasAttackPressed = attack;
            boolean use = client.options.keyUse.isDown();
            if (use && !wasUsePressed) clicksRight.addLast(System.currentTimeMillis());
            wasUsePressed = use;
            long cutoff = System.currentTimeMillis() - 1000;
            while (!clicks.isEmpty() && clicks.peekFirst() < cutoff) clicks.pollFirst();
            while (!clicksRight.isEmpty() && clicksRight.peekFirst() < cutoff) clicksRight.pollFirst();
        });

        HudElementRegistry.addLast(
            Identifier.fromNamespaceAndPath("cao_atrevido_hud", "hud"),
            (ctx, deltaTracker) -> {
                Minecraft client = Minecraft.getInstance();
                if (!hudVisible || client.player == null || client.gui.hud.isHidden()) return;
                renderHud(ctx, client);
            });
    }

    public static void openClassicTitle(Minecraft client) {
        bypassTitleOnce = true;
        client.gui.setScreen(new TitleScreen());
    }

    private static void stopAndExit(Minecraft client) {
        if (client == null || stopCountdown >= 0) return;
        if (client.player != null && !client.hasSingleplayerServer()) {
            client.player.connection.sendCommand("stop");
            client.player.sendSystemMessage(Component.literal(
                "§6[Cao_Atrevido] §fA desligar o servidor e fechar o Minecraft..."));
        } else if (client.player != null) {
            client.player.sendSystemMessage(Component.literal(
                "§6[Cao_Atrevido] §fA guardar o mundo e fechar o Minecraft..."));
        }
        stopCountdown = 20; // 1s p/ o /stop sair antes de fechar
    }

    private static String modeName() {
        return hudMode == 1 ? "Compacto" : hudMode == 2 ? "Só FPS" : "Completo";
    }

    private static String biomeName(Minecraft client) {
        if (client.level == null || client.player == null) return "?";
        return client.level.getBiome(client.player.blockPosition()).unwrapKey()
            .map(k -> k.identifier().getPath()).orElse("?");
    }

    private static String clock(Minecraft client) {
        if (client.level == null) return "--:--";
        long t = Math.floorMod(client.level.getDefaultClockTime(), 24000L);
        long hour = (t / 1000 + 6) % 24;
        long minute = (t % 1000) * 60 / 1000;
        return String.format(Locale.ROOT, "%02d:%02d", hour, minute);
    }

    private static String session() {
        if (sessionStart == 0) return "0:00";
        long s = (System.currentTimeMillis() - sessionStart) / 1000;
        return s >= 3600
            ? String.format(Locale.ROOT, "%d:%02d:%02d", s / 3600, (s % 3600) / 60, s % 60)
            : String.format(Locale.ROOT, "%d:%02d", s / 60, s % 60);
    }

    /** Menor durabilidade (%) entre armadura + mao principal; -1 se nada. */
    private static int lowestDurability(Minecraft client) {
        int lowest = -1;
        for (EquipmentSlot slot : new EquipmentSlot[] {
                EquipmentSlot.HEAD, EquipmentSlot.CHEST, EquipmentSlot.LEGS,
                EquipmentSlot.FEET, EquipmentSlot.MAINHAND }) {
            ItemStack stack = client.player.getItemBySlot(slot);
            if (stack.isEmpty() || !stack.isDamageableItem() || stack.getMaxDamage() <= 0) continue;
            int pct = (int) Math.round(100.0 * (stack.getMaxDamage() - stack.getDamageValue())
                / stack.getMaxDamage());
            if (lowest < 0 || pct < lowest) lowest = pct;
        }
        return lowest;
    }

    private void renderHud(GuiGraphicsExtractor ctx, Minecraft client) {
        var player = client.player;
        int fps = client.getFps();
        if (hudMode == 2) { // só FPS
            String line = "FPS: " + fps;
            ctx.fill(2, 2, 2 + client.font.width(line) + 8, 16, 0x99000000);
            ctx.text(client.font, line, 6, 5, fpsColor(fps), true);
            renderLowHealth(ctx, client);
            return;
        }
        List<String> lines = new ArrayList<>();
        List<Integer> colors = new ArrayList<>();
        lines.add("★ Cao_Atrevido 1.5"); colors.add(0xFFFFD166);
        lines.add("FPS: " + fps + "   CPS: " + clicks.size() + "/" + clicksRight.size());
        colors.add(fpsColor(fps));
        lines.add(String.format(Locale.ROOT, "XYZ: %.1f / %.1f / %.1f",
            player.getX(), player.getY(), player.getZ()));
        colors.add(0xFFFFFFFF);
        if (hudMode == 0) {
            String dimension = client.level == null ? "?"
                : client.level.dimension().identifier().getPath();
            lines.add("Direção: " + player.getDirection().getName()
                + "   Bioma: " + biomeName(client));
            colors.add(0xFFFFFFFF);
            lines.add(String.format(Locale.ROOT, "Velocidade: %.1f m/s   Relógio: %s (%s)",
                speed, clock(client), dimension));
            colors.add(0xFFFFFFFF);
            float absorption = player.getAbsorptionAmount();
            lines.add(String.format(Locale.ROOT, "Sessão: %s   Vida: %.0f%s   Armadura: %d",
                session(), player.getHealth(),
                absorption > 0 ? String.format(Locale.ROOT, "+%.0f", absorption) : "",
                player.getArmorValue()));
            colors.add(player.getHealth() <= 6 ? 0xFFFF5555 : 0xFFFFFFFF);
            int durability = lowestDurability(client);
            if (durability >= 0 && durability <= 25) {
                lines.add("⚠ Durabilidade baixa: " + durability + "%");
                colors.add(0xFFFF5555);
            }
            lines.add("Sprint: " + (toggleSprint ? "ON (V)" : "OFF (V)")
                + "   Zoom: C   F8 modo · F9 copiar");
            colors.add(0xFFCCCCCC);
        }
        int w = 0;
        for (String l : lines) w = Math.max(w, client.font.width(l));
        int x = 6, y = 6, h = lines.size() * 11 + 8;
        ctx.fill(x - 4, y - 4, x + w + 6, y + h, 0x99000000);
        ctx.fill(x - 4, y - 4, x + w + 6, y - 2, 0xCCFFD166);
        for (int i = 0; i < lines.size(); i++) {
            ctx.text(client.font, lines.get(i), x, y + i * 11, colors.get(i), true);
        }
        if (hudMode == 0) {
            renderCompass(ctx, client);
            renderKeystrokes(ctx, client, x, y + h + 6);
        }
        renderLowHealth(ctx, client);
    }

    private static int fpsColor(int fps) {
        return fps >= 120 ? 0xFF7DFF8A : fps >= 60 ? 0xFFFFFFFF
            : fps >= 30 ? 0xFFFFD166 : 0xFFFF5555;
    }

    /** Bússola no topo ao centro: N NE E SE S SW W NW a deslizar com o olhar. */
    private void renderCompass(GuiGraphicsExtractor ctx, Minecraft client) {
        int sw = ctx.guiWidth();
        int bw = 180, bx = (sw - bw) / 2, by = 4;
        ctx.fill(bx, by, bx + bw, by + 14, 0x99000000);
        ctx.fill(bx, by, bx + bw, by + 1, 0xCCFFD166);
        double heading = Math.floorMod((long) (client.player.getYRot() + 180.0), 360L);
        String[] names = { "N", "NE", "E", "SE", "S", "SW", "W", "NW" };
        for (int i = 0; i < names.length; i++) {
            double diff = ((i * 45.0 - heading + 540.0) % 360.0) - 180.0;
            if (Math.abs(diff) > 60) continue;
            int cx = bx + bw / 2 + (int) Math.round(diff * 1.5);
            int tw = client.font.width(names[i]);
            ctx.text(client.font, names[i], cx - tw / 2, by + 3,
                i == 0 ? 0xFFFF5555 : 0xFFFFFFFF, true);
        }
        ctx.fill(bx + bw / 2 - 1, by + 11, bx + bw / 2 + 1, by + 14, 0xFFFFD166);
    }

    /** Moldura vermelha a pulsar quando a vida está baixa. */
    private void renderLowHealth(GuiGraphicsExtractor ctx, Minecraft client) {
        if (client.player.getHealth() > 6 || client.player.getHealth() <= 0) return;
        int sw = ctx.guiWidth(), sh = ctx.guiHeight();
        int alpha = 90 + (int) (70 * (0.5 + 0.5 * Math.sin(System.currentTimeMillis() / 180.0)));
        int color = (alpha << 24) | 0xFF2222;
        ctx.fill(0, 0, sw, 3, color);
        ctx.fill(0, sh - 3, sw, sh, color);
        ctx.fill(0, 0, 3, sh, color);
        ctx.fill(sw - 3, 0, sw, sh, color);
    }

    private void keyBox(GuiGraphicsExtractor ctx, Minecraft client,
                        int x, int y, int w, String label, boolean pressed) {
        ctx.fill(x, y, x + w, y + 22, pressed ? 0xCCFFD166 : 0x99000000);
        int border = pressed ? 0xFFFFD166 : 0x88FFFFFF;
        ctx.fill(x, y, x + w, y + 1, border);
        ctx.fill(x, y + 21, x + w, y + 22, border);
        ctx.fill(x, y, x + 1, y + 22, border);
        ctx.fill(x + w - 1, y, x + w, y + 22, border);
        int tw = client.font.width(label);
        ctx.text(client.font, label, x + (w - tw) / 2, y + 7,
            pressed ? 0xFF000000 : 0xFFFFFFFF, true);
    }

    private void renderKeystrokes(GuiGraphicsExtractor ctx, Minecraft client, int x, int y) {
        var o = client.options;
        keyBox(ctx, client, x + 24, y, 22, "W", o.keyUp.isDown());
        keyBox(ctx, client, x, y + 24, 22, "A", o.keyLeft.isDown());
        keyBox(ctx, client, x + 24, y + 24, 22, "S", o.keyDown.isDown());
        keyBox(ctx, client, x + 48, y + 24, 22, "D", o.keyRight.isDown());
        keyBox(ctx, client, x, y + 48, 34, "LMB", o.keyAttack.isDown());
        keyBox(ctx, client, x + 36, y + 48, 34, "RMB", o.keyUse.isDown());
        keyBox(ctx, client, x, y + 72, 70, "ESPAÇO", o.keyJump.isDown());
    }

    private static Path configPath() {
        return FabricLoader.getInstance().getConfigDir().resolve("cao-atrevido-hud.json");
    }
    private static void loadConfig() {
        try {
            String s = Files.readString(configPath());
            hudVisible = !s.contains("\"hudVisible\": false");
            toggleSprint = s.contains("\"toggleSprint\": true");
            titleEnabled = !s.contains("\"titleEnabled\": false");
            hudMode = s.contains("\"hudMode\": 1") ? 1 : s.contains("\"hudMode\": 2") ? 2 : 0;
        } catch (IOException ignored) { }
    }
    private static void saveConfig() {
        try {
            Files.createDirectories(configPath().getParent());
            Files.writeString(configPath(),
                "{\"hudVisible\": " + hudVisible + ", \"toggleSprint\": " + toggleSprint
                    + ", \"titleEnabled\": " + titleEnabled
                    + ", \"hudMode\": " + hudMode + "}\n");
        } catch (IOException ignored) { }
    }
}
