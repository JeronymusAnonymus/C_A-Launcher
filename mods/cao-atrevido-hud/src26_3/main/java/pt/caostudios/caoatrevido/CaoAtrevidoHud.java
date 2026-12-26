package pt.caostudios.caoatrevido;

import net.fabricmc.api.ClientModInitializer;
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
import com.mojang.blaze3d.platform.InputConstants;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayDeque;
import java.util.Deque;

/** Cao_Atrevido HUD — mod in-game exclusivo C_A Studios (Fabric 26.x). */
public class CaoAtrevidoHud implements ClientModInitializer {
    public static boolean hudVisible = true;
    public static boolean toggleSprint = false;
    public static volatile boolean zooming = false;
    public static boolean titleEnabled = true;
    public static boolean bypassTitleOnce = false;
    private static KeyMapping zoomKey, sprintKey, hudKey, titleKey;
    private static final Deque<Long> clicks = new ArrayDeque<>();
    private static boolean wasAttackPressed = false;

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

        ScreenEvents.AFTER_INIT.register((client, screen, scaledWidth, scaledHeight) -> {
            if (screen instanceof TitleScreen) {
                Screens.getWidgets(screen).add(Button.builder(
                    Component.literal("★ Ecrã C_A (F7)"),
                    b -> client.gui.setScreen(new CaTitleScreen()))
                    .bounds(10, scaledHeight - 32, 132, 22).build());
            }
        });

        ClientTickEvents.END_CLIENT_TICK.register(client -> {
            zooming = zoomKey.isDown();
            while (sprintKey.consumeClick()) {
                toggleSprint = !toggleSprint;
                saveConfig();
                if (client.player != null) client.player.sendSystemMessage(
                    Component.literal("§6[Cao_Atrevido] §fToggle Sprint: " + (toggleSprint ? "§aON" : "§cOFF")));
            }
            while (hudKey.consumeClick()) { hudVisible = !hudVisible; saveConfig(); }
            while (titleKey.consumeClick()) {
                if (client.gui.screen() instanceof CaTitleScreen) openClassicTitle(client);
                else if (client.gui.screen() instanceof TitleScreen) client.gui.setScreen(new CaTitleScreen());
            }
            if (client.player != null && toggleSprint
                    && client.options.keyUp.isDown() && !client.player.isShiftKeyDown()) {
                client.player.setSprinting(true);
            }
            boolean attack = client.options.keyAttack.isDown();
            if (attack && !wasAttackPressed) clicks.addLast(System.currentTimeMillis());
            wasAttackPressed = attack;
            long cutoff = System.currentTimeMillis() - 1000;
            while (!clicks.isEmpty() && clicks.peekFirst() < cutoff) clicks.pollFirst();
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

    private void renderHud(GuiGraphicsExtractor ctx, Minecraft client) {
        var player = client.player;
        String biome = client.level == null ? "?" :
            client.level.getBiome(player.blockPosition()).unwrapKey()
                .map(k -> k.identifier().getPath()).orElse("?");
        String[] lines = {
            "★ Cao_Atrevido",
            "FPS: " + client.getFps() + "   CPS: " + clicks.size(),
            String.format("XYZ: %.1f / %.1f / %.1f", player.getX(), player.getY(), player.getZ()),
            "Direção: " + player.getDirection().getName() + "   Bioma: " + biome,
            "Sprint: " + (toggleSprint ? "ON (V)" : "OFF (V)") + "   Zoom: C",
        };
        int w = 0;
        for (String l : lines) w = Math.max(w, client.font.width(l));
        int x = 6, y = 6, h = lines.length * 11 + 8;
        ctx.fill(x - 4, y - 4, x + w + 6, y + h, 0x66000000);
        ctx.fill(x - 4, y - 4, x + w + 6, y - 3, 0xAAFFD166);
        for (int i = 0; i < lines.length; i++) {
            ctx.text(client.font, lines[i], x, y + i * 11,
                i == 0 ? 0xFFFFD166 : 0xFFFFFFFF, true);
        }
        renderKeystrokes(ctx, client, x, y + h + 6);
    }

    private void keyBox(GuiGraphicsExtractor ctx, Minecraft client, int x, int y, String label, boolean pressed) {
        ctx.fill(x, y, x + 22, y + 22, pressed ? 0xCCFFD166 : 0x66000000);
        int tw = client.font.width(label);
        ctx.text(client.font, label, x + (22 - tw) / 2, y + 7,
            pressed ? 0xFF000000 : 0xFFFFFFFF, true);
    }

    private void renderKeystrokes(GuiGraphicsExtractor ctx, Minecraft client, int x, int y) {
        var o = client.options;
        keyBox(ctx, client, x + 24, y, "W", o.keyUp.isDown());
        keyBox(ctx, client, x, y + 24, "A", o.keyLeft.isDown());
        keyBox(ctx, client, x + 24, y + 24, "S", o.keyDown.isDown());
        keyBox(ctx, client, x + 48, y + 24, "D", o.keyRight.isDown());
        keyBox(ctx, client, x, y + 48, "LMB", o.keyAttack.isDown());
        keyBox(ctx, client, x + 36, y + 48, "RMB", o.keyUse.isDown());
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
        } catch (IOException ignored) { }
    }
    private static void saveConfig() {
        try {
            Files.createDirectories(configPath().getParent());
            Files.writeString(configPath(),
                "{\"hudVisible\": " + hudVisible + ", \"toggleSprint\": " + toggleSprint
                    + ", \"titleEnabled\": " + titleEnabled + "}\n");
        } catch (IOException ignored) { }
    }
}
