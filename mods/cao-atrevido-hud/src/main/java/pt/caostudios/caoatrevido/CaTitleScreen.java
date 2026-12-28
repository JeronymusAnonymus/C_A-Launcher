package pt.caostudios.caoatrevido;

import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.gui.screen.Screen;
import net.minecraft.client.gui.screen.TitleScreen;
import net.minecraft.client.gui.screen.multiplayer.MultiplayerScreen;
import net.minecraft.client.gui.screen.option.OptionsScreen;
import net.minecraft.client.gui.screen.world.SelectWorldScreen;
import net.minecraft.client.gui.widget.ButtonWidget;
import net.minecraft.client.realms.gui.screen.RealmsMainScreen;
import net.minecraft.text.Text;

import java.time.LocalDate;
import java.util.Random;

/**
 * Ecrã inicial C_A com wallpaper rotativo (5 temas, 8s, fade) — desenho original C_A Studios (vidro escuro + dourado),
 * dentro do jogo. Os botões chamam exatamente os ecrãs normais do jogo:
 * um jogador, multijogador, Realms, opções e sair.
 */
public class CaTitleScreen extends Screen {
    private static final int GOLD = 0xFFFFD166;
    private static final int WHITE = 0xFFFFFFFF;
    private static final int SOFT = 0xFFC7D8F0;
    private static final long ROTATE_MS = 8000L;
    private static final long FADE_MS = 900L;
    private static final Object[][] THEMES = {
        {"Noite Voxel", 0x08142C, 0x1B2A52, 0x123B32, 0x2E7D52, "lua"},
        {"Pôr do Sol", 0x2B1055, 0xB84A39, 0x3A2340, 0xE08A4C, "sol"},
        {"Oceano", 0x04263B, 0x0E6E8C, 0x0A3D4D, 0x2FB3A6, "lua"},
        {"Floresta", 0x0B2E1F, 0x2E7D52, 0x143D26, 0x57B25E, "sol"},
        {"Dourado C_A", 0x1A1206, 0x6B4A12, 0x2E2008, 0xFFD166, "sol"},
    };

    public CaTitleScreen() {
        super(Text.literal("C_A"));
    }

    @Override
    protected void init() {
        int cx = this.width / 2;
        int bw = Math.min(260, this.width - 40);
        int x = cx - bw / 2;
        int y = Math.max(96, this.height / 2 - 52);
        addDrawableChild(ButtonWidget.builder(Text.translatable("menu.singleplayer"),
            b -> this.client.setScreen(new SelectWorldScreen(this)))
            .dimensions(x, y, bw, 24).build());
        addDrawableChild(ButtonWidget.builder(Text.literal("★ Hub C_A — portais"),
            b -> this.client.setScreen(new CaHubScreen(this)))
            .dimensions(x, y + 30, bw, 24).build());
        addDrawableChild(ButtonWidget.builder(Text.translatable("menu.multiplayer"),
            b -> this.client.setScreen(new MultiplayerScreen(this)))
            .dimensions(x, y + 60, bw, 24).build());
        addDrawableChild(ButtonWidget.builder(Text.translatable("menu.online"),
            b -> this.client.setScreen(new RealmsMainScreen(this)))
            .dimensions(x, y + 90, bw, 24).build());
        int half = (bw - 6) / 2;
        addDrawableChild(ButtonWidget.builder(Text.translatable("menu.options"),
            b -> this.client.setScreen(new OptionsScreen(this, this.client.options)))
            .dimensions(x, y + 120, half, 22).build());
        addDrawableChild(ButtonWidget.builder(Text.translatable("menu.quit"),
            b -> this.client.scheduleStop())
            .dimensions(x + half + 6, y + 120, half, 22).build());
        addDrawableChild(ButtonWidget.builder(Text.literal("Ecrã clássico (F7)"),
            b -> CaoAtrevidoHud.openClassicTitle(this.client))
            .dimensions(10, this.height - 32, 132, 22).build());
    }

    // SEM @Override de propósito: em 1.20.1 o Screen só tem
    // renderBackground(DrawContext) — esta assinatura de 4 args só existe
    // de 1.20.2 em diante, e o @Override fazia o 1.20.1 nem compilar.
    // Nas versões novas continua a ser o override normal; em 1.20.1 o
    // fundo clássico é desenhado mas o wallpaper opaco de render()
    // cobre-o todo.
    public void renderBackground(DrawContext ctx, int mouseX, int mouseY, float delta) {
        // fundo próprio C_A desenhado em render(); sem panorama clássico
    }

    @Override
    public boolean shouldPause() {
        return false;
    }

    @Override
    public boolean shouldCloseOnEsc() {
        return false;
    }

    private void panel(DrawContext ctx, int x1, int y1, int x2, int y2) {
        ctx.fill(x1, y1, x2, y2, 0xB30A1224);              // vidro escuro
        ctx.fill(x1, y1, x2, y1 + 1, 0xCCFFD166);          // aro dourado
        ctx.fill(x1, y2 - 1, x2, y2, 0x55FFD166);
        ctx.fill(x1, y1, x1 + 1, y2, 0x55FFD166);
        ctx.fill(x2 - 1, y1, x2, y2, 0x55FFD166);
    }

    private static int mix(int a, int b, float t) {
        int r = (int) (((a >> 16) & 255) + (((b >> 16) & 255) - ((a >> 16) & 255)) * t);
        int g = (int) (((a >> 8) & 255) + (((b >> 8) & 255) - ((a >> 8) & 255)) * t);
        int bl = (int) ((a & 255) + ((b & 255) - (a & 255)) * t);
        return 0xFF000000 | (r << 16) | (g << 8) | bl;
    }

    /** Wallpaper rotativo: 5 temas originais, troca a cada 8s com fade. */
    private void wallpaper(DrawContext ctx, long now) {
        int idx = (int) ((now / ROTATE_MS) % THEMES.length);
        int next = (idx + 1) % THEMES.length;
        long inCycle = now % ROTATE_MS;
        float fade = inCycle > ROTATE_MS - FADE_MS
            ? (inCycle - (ROTATE_MS - FADE_MS)) / (float) FADE_MS : 0f;
        drawTheme(ctx, idx, now, 1f);
        if (fade > 0f) {
            drawTheme(ctx, next, now, fade);
            ctx.fill(0, 0, this.width, this.height, ((int) ((1f - fade) * 120) << 24));
        }
        String name = "Wallpaper: " + THEMES[idx][0];
        ctx.drawTextWithShadow(this.textRenderer, name,
            this.width - 12 - this.textRenderer.getWidth(name), this.height - 28, SOFT);
        for (int i = 0; i < THEMES.length; i++) {
            int dx = this.width - 12 - (THEMES.length - i) * 10;
            ctx.fill(dx, this.height - 14, dx + 6, this.height - 8, i == idx ? GOLD : 0x88FFFFFF);
        }
    }

    private void drawTheme(DrawContext ctx, int idx, long now, float alpha) {
        Object[] th = THEMES[idx];
        int top = (Integer) th[1], bottom = (Integer) th[2];
        int block = (Integer) th[3], blockTop = (Integer) th[4];
        int a = (int) (alpha * 255) << 24;
        for (int i = 0; i < 16; i++) {
            int y1 = this.height * i / 16;
            int y2 = this.height * (i + 1) / 16;
            ctx.fill(0, y1, this.width, y2, (mix(top, bottom, i / 15f) & 0x00FFFFFF) | a);
        }
        int astroX = (int) ((now / 240L + idx * 180) % Math.max(1, this.width + 120)) - 60;
        int astroY = 46 + idx * 9;
        int astro = "lua".equals(th[5]) ? 0xFFF4F1DE : 0xFFFFD166;
        ctx.fill(astroX, astroY, astroX + 34, astroY + 34, (astro & 0x00FFFFFF) | a);
        Random rnd = new Random(20261223L + idx * 977L);
        for (int i = 0; i < 42; i++) {
            int bw = 24 + rnd.nextInt(70);
            int bh = 18 + rnd.nextInt(110);
            int x = rnd.nextInt(Math.max(1, this.width));
            ctx.fill(x, this.height - bh, x + bw, this.height, (block & 0x00FFFFFF) | ((int) (alpha * 204) << 24));
            ctx.fill(x, this.height - bh, x + bw, this.height - bh + 5, (blockTop & 0x00FFFFFF) | ((int) (alpha * 204) << 24));
        }
        boolean christmas = LocalDate.now().getMonthValue() == 12;
        Random stars = new Random(7L + idx);
        for (int i = 0; i < 70; i++) {
            int sx = stars.nextInt(Math.max(1, this.width));
            int sy = stars.nextInt(Math.max(1, this.height * 2 / 3));
            if (christmas) sy = (int) ((sy + now / 30 + i * 37) % Math.max(1, this.height));
            ctx.fill(sx, sy, sx + 2, sy + 2, ((int) (alpha * (christmas ? 221 : 136)) << 24) | 0xFFFFFF);
        }
    }

    @Override
    public void render(DrawContext ctx, int mouseX, int mouseY, float delta) {
        boolean christmas = LocalDate.now().getMonthValue() == 12;
        wallpaper(ctx, System.currentTimeMillis());
        int cx = this.width / 2;
        int menuY = Math.max(96, this.height / 2 - 52);
        // barra superior
        panel(ctx, 12, 10, this.width - 12, 34);
        ctx.drawTextWithShadow(this.textRenderer, "C_A LAUNCHER · dentro do jogo", 22, 18, GOLD);
        String ver = this.client.getGameVersion() + " · Fabric";
        ctx.drawTextWithShadow(this.textRenderer, ver,
            this.width - 22 - this.textRenderer.getWidth(ver), 18, SOFT);
        // logótipo original
        ctx.fill(cx - 42, menuY - 66, cx + 42, menuY - 38, 0xB30A1224);
        ctx.drawCenteredTextWithShadow(this.textRenderer, "C_A", cx, menuY - 56, GOLD);
        ctx.drawCenteredTextWithShadow(this.textRenderer, "C A O _ A T R E V I D O", cx, menuY - 24, WHITE);

        // cartões laterais só se houver espaço
        if (this.width >= 760) {
            int py = menuY;
            panel(ctx, 24, py, 214, py + 112);
            ctx.fill(36, py + 12, 72, py + 48, 0xCCFFD166);
            ctx.drawCenteredTextWithShadow(this.textRenderer, "C_A", 54, py + 26, 0xFF1A1206);
            String name = this.client.getSession().getUsername();
            ctx.drawTextWithShadow(this.textRenderer, name, 82, py + 16, WHITE);
            ctx.drawTextWithShadow(this.textRenderer, "conta do jogo", 82, py + 29, SOFT);
            ctx.drawTextWithShadow(this.textRenderer, "★ HUD Cao_Atrevido", 36, py + 60, GOLD);
            ctx.drawTextWithShadow(this.textRenderer, "FPS · XYZ · keystrokes", 36, py + 74, SOFT);
            ctx.drawTextWithShadow(this.textRenderer, "F6 HUD · F7 ecrã clássico", 36, py + 92, SOFT);

            int rx = this.width - 214;
            panel(ctx, rx, py, this.width - 24, py + 112);
            ctx.drawTextWithShadow(this.textRenderer, "NOVO NO C_A", rx + 12, py + 10, GOLD);
            String[] news = {"Wallpaper rotativo", "Ecrã inicial C_A", "Botões de vidro",
                christmas ? "Neve de Natal" : "Efeitos da estação", "HUD Cao_Atrevido"};
            for (int i = 0; i < news.length; i++) {
                ctx.drawTextWithShadow(this.textRenderer, "• " + news[i], rx + 12, py + 28 + i * 15, WHITE);
            }
        }
        ctx.drawCenteredTextWithShadow(this.textRenderer,
            "C_A Studios · ecrã original, funções do jogo", cx, this.height - 18, SOFT);
        super.render(ctx, mouseX, mouseY, delta);
    }
}
