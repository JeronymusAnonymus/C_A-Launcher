package pt.caostudios.caoatrevido;

import net.fabricmc.api.ClientModInitializer;
import net.fabricmc.fabric.api.client.command.v2.ClientCommandManager;
import net.fabricmc.fabric.api.client.command.v2.ClientCommandRegistrationCallback;
import net.fabricmc.fabric.api.client.event.lifecycle.v1.ClientTickEvents;
import net.fabricmc.fabric.api.client.keybinding.v1.KeyBindingHelper;
import net.fabricmc.fabric.api.client.screen.v1.ScreenEvents;
import net.minecraft.client.gui.screen.TitleScreen;
import net.minecraft.client.gui.widget.ButtonWidget;
import net.fabricmc.loader.api.FabricLoader;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.option.KeyBinding;
import net.minecraft.client.util.InputUtil;
import net.minecraft.entity.EquipmentSlot;
import net.minecraft.item.ItemStack;
import net.minecraft.text.Text;
import net.minecraft.util.Identifier;
import org.lwjgl.glfw.GLFW;

import java.io.IOException;
import java.lang.reflect.InvocationHandler;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.List;
import java.util.Locale;

/** Cao_Atrevido HUD 1.5 — mod in-game exclusivo C_A Studios (Fabric Yarn).
 * Novidades 1.5: F8 modo (Completo/Compacto/Só FPS), F9 copiar XYZ,
 * bússola, velocidade, relógio+dimensão, sessão, vida/armadura,
 * durabilidade baixa, CPS LMB/RMB, keystrokes com moldura+ESPAÇO,
 * moldura vermelha com vida baixa. F6 HUD, F7 ecrã, C zoom, V sprint. */
public class CaoAtrevidoHud implements ClientModInitializer {
    public static boolean hudVisible = true;
    public static boolean toggleSprint = false;
    public static volatile boolean zooming = false;
    public static boolean titleEnabled = true;
    public static boolean bypassTitleOnce = false;
    public static int hudMode = 0; // 0 completo, 1 compacto, 2 só FPS (F8)
    private static KeyBinding zoomKey, sprintKey, hudKey, titleKey, modeKey, copyKey;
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
        zoomKey = KeyBindingHelper.registerKeyBinding(makeKey("key.cao_atrevido_hud.zoom", GLFW.GLFW_KEY_C));
        sprintKey = KeyBindingHelper.registerKeyBinding(makeKey("key.cao_atrevido_hud.toggle_sprint", GLFW.GLFW_KEY_V));
        hudKey = KeyBindingHelper.registerKeyBinding(makeKey("key.cao_atrevido_hud.toggle_hud", GLFW.GLFW_KEY_F6));
        titleKey = KeyBindingHelper.registerKeyBinding(makeKey("key.cao_atrevido_hud.title_screen", GLFW.GLFW_KEY_F7));
        modeKey = KeyBindingHelper.registerKeyBinding(makeKey("key.cao_atrevido_hud.hud_mode", GLFW.GLFW_KEY_F8));
        copyKey = KeyBindingHelper.registerKeyBinding(makeKey("key.cao_atrevido_hud.copy_coords", GLFW.GLFW_KEY_F9));

        // /stopandexit (pedido do Miguel): desliga o servidor e fecha o
        // Minecraft. Multiplayer: envia /stop (so desliga se tiveres OP;
        // sem OP o servidor recusa e o jogo fecha na mesma). Singleplayer:
        // o servidor integrado guarda e desliga ao fechar.
        ClientCommandRegistrationCallback.EVENT.register((dispatcher, registryAccess) ->
            dispatcher.register(ClientCommandManager.literal("stopandexit")
                .executes(ctx -> { stopAndExit(MinecraftClient.getInstance()); return 1; })));

        // botão para voltar ao ecrã C_A a partir do ecrã clássico
        ScreenEvents.AFTER_INIT.register((client, screen, scaledWidth, scaledHeight) -> {
            if (screen instanceof TitleScreen) {
                addScreenButton(screen, ButtonWidget.builder(
                    Text.literal("★ Ecrã C_A (F7)"),
                    b -> client.setScreen(new CaTitleScreen()))
                    .dimensions(10, scaledHeight - 32, 132, 22).build());
            }
        });

        ClientTickEvents.END_CLIENT_TICK.register(client -> {
            if (stopCountdown > 0 && --stopCountdown == 0) client.scheduleStop();
            zooming = zoomKey.isPressed();
            while (sprintKey.wasPressed()) {
                toggleSprint = !toggleSprint;
                saveConfig();
                if (client.player != null) client.player.sendMessage(
                    Text.literal("§6[Cao_Atrevido] §fToggle Sprint: " + (toggleSprint ? "§aON" : "§cOFF")), true);
            }
            while (hudKey.wasPressed()) { hudVisible = !hudVisible; saveConfig(); }
            while (modeKey.wasPressed()) {
                hudMode = (hudMode + 1) % 3;
                hudVisible = true;
                saveConfig();
                if (client.player != null) client.player.sendMessage(
                    Text.literal("§6[Cao_Atrevido] §fHUD: " + modeName()), true);
            }
            while (copyKey.wasPressed()) {
                if (client.player != null) {
                    var pl = client.player;
                    String coords = String.format(Locale.ROOT, "XYZ: %.1f / %.1f / %.1f (%s)",
                        pl.getX(), pl.getY(), pl.getZ(), biomeName(client));
                    client.keyboard.setClipboard(coords);
                    pl.sendMessage(Text.literal(
                        "§6[Cao_Atrevido] §fCoordenadas copiadas: §e" + coords), true);
                }
            }
            while (titleKey.wasPressed()) {
                if (client.currentScreen instanceof CaTitleScreen) openClassicTitle(client);
                else if (client.currentScreen instanceof TitleScreen) client.setScreen(new CaTitleScreen());
            }
            if (client.player != null && toggleSprint
                    && client.options.forwardKey.isPressed() && !client.player.isSneaking()) {
                client.player.setSprinting(true);
            }
            if (client.player != null) {
                if (sessionStart == 0) sessionStart = System.currentTimeMillis();
                double px = client.player.getX(), pz = client.player.getZ();
                if (!Double.isNaN(prevX)) {
                    double d = Math.hypot(px - prevX, pz - prevZ);
                    speed = speed * 0.7 + (d > 10 ? 0 : d * 20.0) * 0.3;
                }
                prevX = px; prevZ = pz;
            } else {
                sessionStart = 0; prevX = Double.NaN; speed = 0;
            }
            boolean attack = client.options.attackKey.isPressed();
            if (attack && !wasAttackPressed) clicks.addLast(System.currentTimeMillis());
            wasAttackPressed = attack;
            boolean use = client.options.useKey.isPressed();
            if (use && !wasUsePressed) clicksRight.addLast(System.currentTimeMillis());
            wasUsePressed = use;
            long cutoff = System.currentTimeMillis() - 1000;
            while (!clicks.isEmpty() && clicks.peekFirst() < cutoff) clicks.pollFirst();
            while (!clicksRight.isEmpty() && clicksRight.peekFirst() < cutoff) clicksRight.pollFirst();
        });

        registerHud();
    }

    /**
     * Regista o HUD sem depender diretamente de nenhuma das duas APIs:
     * HudRenderCallback foi depreciado na Fabric API 0.116 e a API de HUD
     * foi totalmente reescrita em 1.21.6 (HudElementRegistry). Por
     * reflexao usa-se a nova onde existir e a antiga nas restantes,
     * para o mesmo fonte compilar de 1.20.1 a 1.21.11.
     */
    private void registerHud() {
        InvocationHandler handler = (proxy, method, args) -> {
            if (method.getName().equals("hashCode")) return System.identityHashCode(proxy);
            if (method.getName().equals("equals")) return proxy == args[0];
            if (method.getName().equals("toString")) return "CaoAtrevidoHud";
            MinecraftClient client = MinecraftClient.getInstance();
            if (hudVisible && client.player != null && !client.options.hudHidden
                    && args != null && args.length > 0 && args[0] instanceof DrawContext ctx) {
                renderHud(ctx, client);
            }
            return null;
        };
        try {
            Class<?> registry = Class.forName(
                "net.fabricmc.fabric.api.client.rendering.v1.hud.HudElementRegistry");
            Class<?> element = Class.forName(
                "net.fabricmc.fabric.api.client.rendering.v1.hud.HudElement");
            Object listener = Proxy.newProxyInstance(
                getClass().getClassLoader(), new Class<?>[] { element }, handler);
            registry.getMethod("addLast", Identifier.class, element)
                .invoke(null, Identifier.tryParse("cao_atrevido_hud:hud"), listener);
            return;
        } catch (Exception ignored) {
            // versao antiga: cai para o HudRenderCallback abaixo
        }
        try {
            Class<?> callback = Class.forName(
                "net.fabricmc.fabric.api.client.rendering.v1.HudRenderCallback");
            Object listener = Proxy.newProxyInstance(
                getClass().getClassLoader(), new Class<?>[] { callback }, handler);
            Object event = callback.getField("EVENT").get(null);
            for (Method m : event.getClass().getMethods()) {
                if (m.getName().equals("register") && m.getParameterCount() == 1) {
                    m.invoke(event, listener);
                    return;
                }
            }
            throw new IllegalStateException("HudRenderCallback.EVENT.register nao encontrado");
        } catch (Exception e) {
            throw new IllegalStateException("API de HUD desconhecida", e);
        }
    }

    /** Screens.getButtons (Yarn antigo) / getWidgets (novo), por reflexao. */
    @SuppressWarnings({ "unchecked", "rawtypes" })
    private static void addScreenButton(Object screen, ButtonWidget button) {
        try {
            Class<?> screens = Class.forName(
                "net.fabricmc.fabric.api.client.screen.v1.Screens");
            for (String name : new String[] { "getButtons", "getWidgets" }) {
                try {
                    Object list = screens.getMethod(name,
                        net.minecraft.client.gui.screen.Screen.class).invoke(null, screen);
                    ((java.util.List) list).add(button);
                    return;
                } catch (NoSuchMethodException ignored) {
                    // tenta o outro nome
                }
            }
        } catch (Exception ignored) {
            // sem botao extra no ecra classico; F7 continua a funcionar
        }
    }


    private static Object keyCategory;

    /**
     * KeyBinding muda em 1.21.9 (categoria String -> objeto Category):
     * construir por reflexao. A categoria cria-se UMA vez (create, nao
     * register — e registar a mesma categoria duas vezes da excecao,
     * por isso fica em cache para as 4 teclas).
     */
    private static KeyBinding makeKey(String translationKey, int code) {
        try {
            for (java.lang.reflect.Constructor<?> c : KeyBinding.class.getConstructors()) {
                Class<?>[] t = c.getParameterTypes();
                if (t.length != 4 || t[0] != String.class || t[2] != int.class) continue;
                Object category;
                if (t[3] == String.class) {
                    category = "Cao_Atrevido";
                } else {
                    if (keyCategory == null) {
                        Identifier id = Identifier.tryParse("cao_atrevido_hud:main");
                        try {
                            keyCategory = t[3].getMethod("create", Identifier.class)
                                .invoke(null, id);
                        } catch (NoSuchMethodException e) {
                            keyCategory = t[3].getMethod("register", Identifier.class)
                                .invoke(null, id);
                        }
                    }
                    category = keyCategory;
                }
                return (KeyBinding) c.newInstance(translationKey, InputUtil.Type.KEYSYM, code, category);
            }
        } catch (Exception e) {
            throw new IllegalStateException("KeyBinding API desconhecida", e);
        }
        throw new IllegalStateException("KeyBinding API desconhecida");
    }

    public static void openClassicTitle(MinecraftClient client) {
        bypassTitleOnce = true;
        client.setScreen(new TitleScreen());
    }

    private static void stopAndExit(MinecraftClient client) {
        if (client == null || stopCountdown >= 0) return;
        if (client.player != null && !client.isInSingleplayer()) {
            client.player.networkHandler.sendChatCommand("stop");
            client.player.sendMessage(Text.literal(
                "§6[Cao_Atrevido] §fA desligar o servidor e fechar o Minecraft..."), true);
        } else if (client.player != null) {
            client.player.sendMessage(Text.literal(
                "§6[Cao_Atrevido] §fA guardar o mundo e fechar o Minecraft..."), true);
        }
        stopCountdown = 20; // 1s p/ o /stop sair antes de fechar
    }

    private static String modeName() {
        return hudMode == 1 ? "Compacto" : hudMode == 2 ? "Só FPS" : "Completo";
    }

    private static String biomeName(MinecraftClient client) {
        if (client.world == null || client.player == null) return "?";
        return client.world.getBiome(client.player.getBlockPos()).getKey()
            .map(k -> k.getValue().getPath()).orElse("?");
    }

    private static String clock(MinecraftClient client) {
        if (client.world == null) return "--:--";
        long t = Math.floorMod(client.world.getTimeOfDay(), 24000L);
        return String.format(Locale.ROOT, "%02d:%02d",
            (t / 1000 + 6) % 24, (t % 1000) * 60 / 1000);
    }

    private static String session() {
        if (sessionStart == 0) return "0:00";
        long sec = (System.currentTimeMillis() - sessionStart) / 1000;
        return sec >= 3600
            ? String.format(Locale.ROOT, "%d:%02d:%02d", sec / 3600, (sec % 3600) / 60, sec % 60)
            : String.format(Locale.ROOT, "%d:%02d", sec / 60, sec % 60);
    }

    private static int lowestDurability(MinecraftClient client) {
        int lowest = -1;
        for (EquipmentSlot slot : new EquipmentSlot[] {
                EquipmentSlot.HEAD, EquipmentSlot.CHEST, EquipmentSlot.LEGS,
                EquipmentSlot.FEET, EquipmentSlot.MAINHAND }) {
            ItemStack stack = client.player.getEquippedStack(slot);
            if (stack.isEmpty() || !stack.isDamageable() || stack.getMaxDamage() <= 0) continue;
            int pct = (int) Math.round(100.0 * (stack.getMaxDamage() - stack.getDamage())
                / stack.getMaxDamage());
            if (lowest < 0 || pct < lowest) lowest = pct;
        }
        return lowest;
    }

    private static int fpsColor(int fps) {
        return fps >= 120 ? 0xFF7DFF8A : fps >= 60 ? 0xFFFFFFFF
            : fps >= 30 ? 0xFFFFD166 : 0xFFFF5555;
    }

    private void renderHud(DrawContext ctx, MinecraftClient client) {
        var player = client.player;
        int fps = client.getCurrentFps();
        if (hudMode == 2) {
            String line = "FPS: " + fps;
            ctx.fill(2, 2, 2 + client.textRenderer.getWidth(line) + 8, 16, 0x99000000);
            ctx.drawTextWithShadow(client.textRenderer, line, 6, 5, fpsColor(fps));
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
            String dimension = client.world == null ? "?"
                : client.world.getRegistryKey().getValue().getPath();
            lines.add("Direção: " + player.getHorizontalFacing().name().toLowerCase(Locale.ROOT)
                + "   Bioma: " + biomeName(client));
            colors.add(0xFFFFFFFF);
            lines.add(String.format(Locale.ROOT, "Velocidade: %.1f m/s   Relógio: %s (%s)",
                speed, clock(client), dimension));
            colors.add(0xFFFFFFFF);
            float absorption = player.getAbsorptionAmount();
            lines.add(String.format(Locale.ROOT, "Sessão: %s   Vida: %.0f%s   Armadura: %d",
                session(), player.getHealth(),
                absorption > 0 ? String.format(Locale.ROOT, "+%.0f", absorption) : "",
                player.getArmor()));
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
        for (String l : lines) w = Math.max(w, client.textRenderer.getWidth(l));
        int x = 6, y = 6, h = lines.size() * 11 + 8;
        ctx.fill(x - 4, y - 4, x + w + 6, y + h, 0x99000000);
        ctx.fill(x - 4, y - 4, x + w + 6, y - 2, 0xCCFFD166);
        for (int i = 0; i < lines.size(); i++) {
            ctx.drawTextWithShadow(client.textRenderer, lines.get(i), x, y + i * 11, colors.get(i));
        }
        if (hudMode == 0) {
            renderCompass(ctx, client);
            renderKeystrokes(ctx, client, x, y + h + 6);
        }
        renderLowHealth(ctx, client);
    }

    private void renderCompass(DrawContext ctx, MinecraftClient client) {
        int sw = ctx.getScaledWindowWidth();
        int bw = 180, bx = (sw - bw) / 2, by = 4;
        ctx.fill(bx, by, bx + bw, by + 14, 0x99000000);
        ctx.fill(bx, by, bx + bw, by + 1, 0xCCFFD166);
        double heading = Math.floorMod((long) (client.player.getYaw() + 180.0), 360L);
        String[] names = { "N", "NE", "E", "SE", "S", "SW", "W", "NW" };
        for (int i = 0; i < names.length; i++) {
            double diff = ((i * 45.0 - heading + 540.0) % 360.0) - 180.0;
            if (Math.abs(diff) > 60) continue;
            int cx = bx + bw / 2 + (int) Math.round(diff * 1.5);
            int tw = client.textRenderer.getWidth(names[i]);
            ctx.drawTextWithShadow(client.textRenderer, names[i], cx - tw / 2, by + 3,
                i == 0 ? 0xFFFF5555 : 0xFFFFFFFF);
        }
        ctx.fill(bx + bw / 2 - 1, by + 11, bx + bw / 2 + 1, by + 14, 0xFFFFD166);
    }

    private void renderLowHealth(DrawContext ctx, MinecraftClient client) {
        if (client.player.getHealth() > 6 || client.player.getHealth() <= 0) return;
        int sw = ctx.getScaledWindowWidth(), sh = ctx.getScaledWindowHeight();
        int alpha = 90 + (int) (70 * (0.5 + 0.5 * Math.sin(System.currentTimeMillis() / 180.0)));
        int color = (alpha << 24) | 0xFF2222;
        ctx.fill(0, 0, sw, 3, color);
        ctx.fill(0, sh - 3, sw, sh, color);
        ctx.fill(0, 0, 3, sh, color);
        ctx.fill(sw - 3, 0, sw, sh, color);
    }

    private void keyBox(DrawContext ctx, MinecraftClient client,
                        int x, int y, int w, String label, boolean pressed) {
        ctx.fill(x, y, x + w, y + 22, pressed ? 0xCCFFD166 : 0x99000000);
        int border = pressed ? 0xFFFFD166 : 0x88FFFFFF;
        ctx.fill(x, y, x + w, y + 1, border);
        ctx.fill(x, y + 21, x + w, y + 22, border);
        ctx.fill(x, y, x + 1, y + 22, border);
        ctx.fill(x + w - 1, y, x + w, y + 22, border);
        int tw = client.textRenderer.getWidth(label);
        ctx.drawTextWithShadow(client.textRenderer, label, x + (w - tw) / 2, y + 7,
            pressed ? 0xFF000000 : 0xFFFFFFFF);
    }

    private void renderKeystrokes(DrawContext ctx, MinecraftClient client, int x, int y) {
        var o = client.options;
        keyBox(ctx, client, x + 24, y, 22, "W", o.forwardKey.isPressed());
        keyBox(ctx, client, x, y + 24, 22, "A", o.leftKey.isPressed());
        keyBox(ctx, client, x + 24, y + 24, 22, "S", o.backKey.isPressed());
        keyBox(ctx, client, x + 48, y + 24, 22, "D", o.rightKey.isPressed());
        keyBox(ctx, client, x, y + 48, 34, "LMB", o.attackKey.isPressed());
        keyBox(ctx, client, x + 36, y + 48, 34, "RMB", o.useKey.isPressed());
        keyBox(ctx, client, x, y + 72, 70, "ESPAÇO", o.jumpKey.isPressed());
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
                    + ", \"titleEnabled\": " + titleEnabled + ", \"hudMode\": " + hudMode + "}\n");
        } catch (IOException ignored) { }
    }
}
