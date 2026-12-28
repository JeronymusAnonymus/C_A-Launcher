package pt.caostudios.caoatrevido;

import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.gui.screen.Screen;
import net.minecraft.client.gui.screen.multiplayer.ConnectScreen;
import net.minecraft.client.gui.screen.multiplayer.MultiplayerScreen;
import net.minecraft.client.gui.screen.world.SelectWorldScreen;
import net.minecraft.client.gui.widget.ButtonWidget;
import net.minecraft.client.network.CookieStorage;
import net.minecraft.client.network.ServerAddress;
import net.minecraft.client.network.ServerInfo;
import net.minecraft.text.Text;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Hub C_A (Yarn): praca grande desenhada por codigo com arcos-portal
 * animados. Cada portal e um servidor guardado no C_A Launcher; Entrar
 * liga mesmo a esse servidor pelo caminho oficial (ConnectScreen).
 * Nao e um servidor-mundo alojado: e o hub visual do cliente.
 */
public class CaHubScreen extends Screen {
    private static final int GOLD = 0xFFFFD166;
    private static final int WHITE = 0xFFFFFFFF;
    private static final int SOFT = 0xFFC7D8F0;
    private static final int[] SWIRL = {0xFF7B2FF7, 0xFF2FB3A6, 0xFFFFD166, 0xFF4A90D9,
        0xFFE08A4C, 0xFF57B25E, 0xFFB84A39, 0xFF9B5DE5};
    private final Screen parent;
    private final List<Portal> portals = loadPortals();

    private record Portal(String name, String address, String kind) { }

    /** Servidores guardados no C_A Launcher (config.json), sem inventar:
        le os mesmos caminhos que o Launcher usa por sistema. Se nao houver
        config (mod instalado a mao), fica o servidor C_A conhecido. */
    private static List<Portal> loadPortals() {
        List<Portal> out = new ArrayList<>();
        String home = System.getProperty("user.home", "");
        List<Path> candidates = new ArrayList<>();
        String appdata = System.getenv("APPDATA");
        if (appdata != null && !appdata.isBlank())
            candidates.add(Path.of(appdata, "C_A-Launcher", "config.json"));
        String xdg = System.getenv("XDG_CONFIG_HOME");
        if (xdg != null && !xdg.isBlank())
            candidates.add(Path.of(xdg, "ca-launcher", "config.json"));
        candidates.add(Path.of(home, ".config", "ca-launcher", "config.json"));
        candidates.add(Path.of(home, "Library", "Application Support", "C_A-Launcher", "config.json"));
        candidates.add(Path.of(home, "AppData", "Roaming", "C_A-Launcher", "config.json"));
        Pattern p = Pattern.compile(
            "\"name\"\\s*:\\s*\"([^\"]{1,48})\"\\s*,\\s*\"address\"\\s*:\\s*\"([^\"]{3,80})\"");
        for (Path cfg : candidates) {
            try {
                if (!Files.isRegularFile(cfg)) continue;
                String text = Files.readString(cfg);
                Matcher m = p.matcher(text);
                while (m.find() && out.size() < 8) {
                    String name = m.group(1).trim(), address = m.group(2).trim();
                    if (!address.matches("[A-Za-z0-9._-]+(:[0-9]{1,5})?")) continue;
                    if (out.stream().noneMatch(s -> s.address().equalsIgnoreCase(address)))
                        out.add(new Portal(name.isEmpty() ? address : name, address, "server"));
                }
                if (!out.isEmpty()) break;
            } catch (Exception ignored) { }
        }
        if (out.isEmpty())
            out.add(new Portal("Umasimplescasa4ever", "Umasimplescasa4ever.aternos.me", "server"));
        // Portais extra para a praca nunca ficar vazia e para gerir servidores.
        if (out.size() < 4) out.add(new Portal("Os meus mundos", "singleplayer", "worlds"));
        if (out.size() < 4) out.add(new Portal("Multijogador", "todos os servidores", "multiplayer"));
        return out;
    }

    private int cols() { return Math.min(4, Math.max(1, portals.size())); }
    private int rows() { return (portals.size() + cols() - 1) / cols(); }
    private int portalW() {
        int avail = Math.max(220, this.width - 48);
        return Math.min(168, (avail - (cols() - 1) * 16) / cols());
    }
    private int portalH() {
        int avail = Math.max(150, this.height - 150);
        return Math.max(104, Math.min(190, (avail - (rows() - 1) * 34) / rows()));
    }
    private int startX() {
        int total = cols() * portalW() + (cols() - 1) * 16;
        return (this.width - total) / 2;
    }
    private int startY() { return Math.max(72, (this.height - (rows() * (portalH() + 34))) / 2 + 18); }
    private int px(int i) { return startX() + (i % cols()) * (portalW() + 16); }
    private int py(int i) { return startY() + (i / cols()) * (portalH() + 34); }
    private static String trim(String s, int max) {
        return s.length() <= max ? s : s.substring(0, Math.max(1, max - 1)) + "…";
    }

    public CaHubScreen(Screen parent) {
        super(Text.literal("Hub C_A"));
        this.parent = parent;
    }

    @Override
    protected void init() {
        for (int i = 0; i < portals.size(); i++) {
            Portal portal = portals.get(i);
            String label = "server".equals(portal.kind()) ? "▶ Entrar no portal" : "▶ Abrir";
            addDrawableChild(ButtonWidget.builder(Text.literal(label),
                b -> open(portal)).dimensions(px(i), py(i) + portalH() + 6, portalW(), 22).build());
        }
        addDrawableChild(ButtonWidget.builder(Text.literal("← Voltar"),
            b -> this.client.setScreen(parent)).dimensions(10, this.height - 32, 92, 22).build());
        addDrawableChild(ButtonWidget.builder(Text.literal("Todos os servidores"),
            b -> this.client.setScreen(new MultiplayerScreen(this)))
            .dimensions(this.width - 162, this.height - 32, 152, 22).build());
    }

    private void open(Portal portal) {
        if ("worlds".equals(portal.kind())) {
            this.client.setScreen(new SelectWorldScreen(this));
        } else if ("multiplayer".equals(portal.kind())) {
            this.client.setScreen(new MultiplayerScreen(this));
        } else {
            ConnectScreen.connect(this, this.client, ServerAddress.parse(portal.address()),
                new ServerInfo(portal.name(), portal.address(), ServerInfo.ServerType.OTHER),
                false, new CookieStorage(Map.of()));
        }
    }

    public void renderBackground(DrawContext ctx, int mouseX, int mouseY, float delta) { }
    @Override public boolean shouldPause() { return false; }

    private void plaza(DrawContext ctx) {
        for (int i = 0; i < 16; i++) {
            int y1 = this.height * i / 16, y2 = this.height * (i + 1) / 16;
            int top = 0x08142C, bottom = 0x2A1B52;
            int r = ((top >> 16) & 255) + (int) ((((bottom >> 16) & 255) - ((top >> 16) & 255)) * i / 15f);
            int g = ((top >> 8) & 255) + (int) ((((bottom >> 8) & 255) - ((top >> 8) & 255)) * i / 15f);
            int b = (top & 255) + (int) (((bottom & 255) - (top & 255)) * i / 15f);
            ctx.fill(0, y1, this.width, y2, 0xFF000000 | (r << 16) | (g << 8) | b);
        }
        Random stars = new Random(42L);
        for (int i = 0; i < 90; i++) {
            int sx = stars.nextInt(Math.max(1, this.width));
            int sy = stars.nextInt(Math.max(1, this.height * 2 / 3));
            ctx.fill(sx, sy, sx + 2, sy + 2, 0xAAFFFFFF);
        }
        int cx = this.width / 2;
        ctx.fill(cx - 26, 34, cx + 26, startY() + 8, 0xCC101E3C);
        ctx.fill(cx - 34, 28, cx + 34, 38, 0xCCFFD166);
        ctx.drawCenteredTextWithShadow(this.textRenderer, "C_A", cx, 44, GOLD);
        int floorY = Math.min(this.height - 42, startY() + rows() * (portalH() + 34) + 8);
        ctx.fill(0, floorY, this.width, this.height, 0xFF14213D);
        for (int x = 0; x < this.width; x += 36) ctx.fill(x, floorY, x + 2, this.height, 0x334A90D9);
        ctx.fill(cx - 54, floorY, cx + 54, this.height, 0x55FFD166);
    }

    private void portal(DrawContext ctx, int i, long now) {
        Portal p = portals.get(i);
        int x = px(i), y = py(i), w = portalW(), h = portalH();
        int color = SWIRL[i % SWIRL.length];
        ctx.fill(x, y + 14, x + 10, y + h, 0xFF1B2A52);
        ctx.fill(x + w - 10, y + 14, x + w, y + h, 0xFF1B2A52);
        ctx.fill(x, y, x + w, y + 16, 0xFF1B2A52);
        ctx.fill(x, y, x + w, y + 3, GOLD);
        ctx.fill(x + 10, y + 16, x + w - 10, y + h, 0xFF0A1224);
        for (int s = 0; s < 7; s++) {
            int inset = 14 + s * 5;
            int yy = y + 20 + (int) ((now / 90 + s * 17 + i * 31) % Math.max(20, h - 34));
            ctx.fill(x + inset, yy, x + w - inset, yy + 5,
                (color & 0x00FFFFFF) | ((150 - s * 16) << 24));
        }
        ctx.fill(x + w / 2 - 2, y + 22, x + w / 2 + 2, y + h - 8, 0x66FFFFFF);
        ctx.drawCenteredTextWithShadow(this.textRenderer, trim(p.name(), 24), x + w / 2, y + h - 24, WHITE);
        ctx.drawCenteredTextWithShadow(this.textRenderer, trim(p.address(), 28), x + w / 2, y + h - 13, SOFT);
    }

    @Override
    public void render(DrawContext ctx, int mouseX, int mouseY, float delta) {
        long now = System.currentTimeMillis();
        plaza(ctx);
        ctx.drawCenteredTextWithShadow(this.textRenderer, "★ HUB C_A ★", this.width / 2, 12, GOLD);
        ctx.drawCenteredTextWithShadow(this.textRenderer,
            "Escolhe um portal para entrar num servidor", this.width / 2, 24, SOFT);
        for (int i = 0; i < portals.size(); i++) portal(ctx, i, now);
        super.render(ctx, mouseX, mouseY, delta);
    }
}
