package pt.caostudios.caoatrevido;

import net.fabricmc.api.ClientModInitializer;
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
import java.util.Deque;

/** Cao_Atrevido HUD — mod in-game exclusivo C_A Studios (Fabric 1.21.4). */
public class CaoAtrevidoHud implements ClientModInitializer {
    public static boolean hudVisible = true;
    public static boolean toggleSprint = false;
    public static volatile boolean zooming = false;
    public static boolean titleEnabled = true;
    public static boolean bypassTitleOnce = false;
    private static KeyBinding zoomKey, sprintKey, hudKey, titleKey;
    private static final Deque<Long> clicks = new ArrayDeque<>();
    private static boolean wasAttackPressed = false;

    @Override
    public void onInitializeClient() {
        loadConfig();
        zoomKey = KeyBindingHelper.registerKeyBinding(makeKey("key.cao_atrevido_hud.zoom", GLFW.GLFW_KEY_C));
        sprintKey = KeyBindingHelper.registerKeyBinding(makeKey("key.cao_atrevido_hud.toggle_sprint", GLFW.GLFW_KEY_V));
        hudKey = KeyBindingHelper.registerKeyBinding(makeKey("key.cao_atrevido_hud.toggle_hud", GLFW.GLFW_KEY_F6));
        titleKey = KeyBindingHelper.registerKeyBinding(makeKey("key.cao_atrevido_hud.title_screen", GLFW.GLFW_KEY_F7));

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
            zooming = zoomKey.isPressed();
            while (sprintKey.wasPressed()) {
                toggleSprint = !toggleSprint;
                saveConfig();
                if (client.player != null) client.player.sendMessage(
                    Text.literal("§6[Cao_Atrevido] §fToggle Sprint: " + (toggleSprint ? "§aON" : "§cOFF")), true);
            }
            while (hudKey.wasPressed()) { hudVisible = !hudVisible; saveConfig(); }
            while (titleKey.wasPressed()) {
                if (client.currentScreen instanceof CaTitleScreen) openClassicTitle(client);
                else if (client.currentScreen instanceof TitleScreen) client.setScreen(new CaTitleScreen());
            }
            if (client.player != null && toggleSprint
                    && client.options.forwardKey.isPressed() && !client.player.isSneaking()) {
                client.player.setSprinting(true);
            }
            boolean attack = client.options.attackKey.isPressed();
            if (attack && !wasAttackPressed) clicks.addLast(System.currentTimeMillis());
            wasAttackPressed = attack;
            long cutoff = System.currentTimeMillis() - 1000;
            while (!clicks.isEmpty() && clicks.peekFirst() < cutoff) clicks.pollFirst();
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

    private void renderHud(DrawContext ctx, MinecraftClient client) {
        var player = client.player;
        String biome = client.world == null ? "?" :
            client.world.getBiome(player.getBlockPos()).getKey()
                .map(k -> k.getValue().getPath()).orElse("?");
        String[] lines = {
            "★ Cao_Atrevido",
            "FPS: " + client.getCurrentFps() + "   CPS: " + clicks.size(),
            String.format("XYZ: %.1f / %.1f / %.1f", player.getX(), player.getY(), player.getZ()),
            "Direção: " + player.getHorizontalFacing().name().toLowerCase(java.util.Locale.ROOT) + "   Bioma: " + biome,
            "Sprint: " + (toggleSprint ? "ON (V)" : "OFF (V)") + "   Zoom: C",
        };
        int w = 0;
        for (String l : lines) w = Math.max(w, client.textRenderer.getWidth(l));
        int x = 6, y = 6, h = lines.length * 11 + 8;
        ctx.fill(x - 4, y - 4, x + w + 6, y + h, 0x66000000);          // vidro escuro
        ctx.fill(x - 4, y - 4, x + w + 6, y - 3, 0xAAFFD166);          // aro dourado C_A
        for (int i = 0; i < lines.length; i++) {
            ctx.drawTextWithShadow(client.textRenderer, lines[i], x, y + i * 11,
                i == 0 ? 0xFFFFD166 : 0xFFFFFFFF);
        }
        renderKeystrokes(ctx, client, x, y + h + 6);
    }

    private void keyBox(DrawContext ctx, MinecraftClient client, int x, int y, String label, boolean pressed) {
        ctx.fill(x, y, x + 22, y + 22, pressed ? 0xCCFFD166 : 0x66000000);
        int tw = client.textRenderer.getWidth(label);
        ctx.drawTextWithShadow(client.textRenderer, label, x + (22 - tw) / 2, y + 7,
            pressed ? 0xFF000000 : 0xFFFFFFFF);
    }

    private void renderKeystrokes(DrawContext ctx, MinecraftClient client, int x, int y) {
        var o = client.options;
        keyBox(ctx, client, x + 24, y, "W", o.forwardKey.isPressed());
        keyBox(ctx, client, x, y + 24, "A", o.leftKey.isPressed());
        keyBox(ctx, client, x + 24, y + 24, "S", o.backKey.isPressed());
        keyBox(ctx, client, x + 48, y + 24, "D", o.rightKey.isPressed());
        keyBox(ctx, client, x, y + 48, "LMB", o.attackKey.isPressed());
        keyBox(ctx, client, x + 36, y + 48, "RMB", o.useKey.isPressed());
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
