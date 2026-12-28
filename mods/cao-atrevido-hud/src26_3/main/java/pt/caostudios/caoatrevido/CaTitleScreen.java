package pt.caostudios.caoatrevido;

import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.gui.components.Button;
import net.minecraft.client.gui.components.PlayerFaceExtractor;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.gui.screens.TitleScreen;
import net.minecraft.client.gui.screens.multiplayer.JoinMultiplayerScreen;
import net.minecraft.client.gui.screens.options.OptionsScreen;
import net.minecraft.client.gui.screens.worldselection.SelectWorldScreen;
import com.mojang.realmsclient.RealmsMainScreen;
import net.minecraft.network.chat.Component;

import java.time.LocalDate;
import java.util.Random;

/**
 * Ecrã inicial C_A com wallpaper rotativo (26.x): 5 temas originais
 * C_A Studios desenhados por código, troca a cada 8 segundos com fade.
 * Os botões chamam exatamente os ecrãs normais do jogo.
 */
public class CaTitleScreen extends Screen {
    private static final int GOLD = 0xFFFFD166;
    private static final int WHITE = 0xFFFFFFFF;
    private static final int SOFT = 0xFFC7D8F0;
    private static final long ROTATE_MS = 8000L;
    private static final long FADE_MS = 900L;

    // nome, céu topo RGB, céu fundo RGB, bloco RGB, topo do bloco RGB, astro
    private static final Object[][] THEMES = {
        {"Noite Voxel", 0x08142C, 0x1B2A52, 0x123B32, 0x2E7D52, "lua"},
        {"Pôr do Sol", 0x2B1055, 0xB84A39, 0x3A2340, 0xE08A4C, "sol"},
        {"Oceano", 0x04263B, 0x0E6E8C, 0x0A3D4D, 0x2FB3A6, "lua"},
        {"Floresta", 0x0B2E1F, 0x2E7D52, 0x143D26, 0x57B25E, "sol"},
        {"Dourado C_A", 0x1A1206, 0x6B4A12, 0x2E2008, 0xFFD166, "sol"},
    };

    public CaTitleScreen() {
        super(Component.literal("C_A"));
    }

    @Override
    protected void init() {
        int cx = this.width / 2;
        int bw = Math.min(260, this.width - 40);
        int x = cx - bw / 2;
        int y = Math.max(96, this.height / 2 - 52);
        addRenderableWidget(Button.builder(Component.translatable("menu.singleplayer"),
            b -> this.minecraft.gui.setScreen(new SelectWorldScreen(this)))
            .bounds(x, y, bw, 24).build());
        addRenderableWidget(Button.builder(Component.literal("★ Hub C_A — portais"),
            b -> this.minecraft.gui.setScreen(new CaHubScreen(this)))
            .bounds(x, y + 30, bw, 24).build());
        addRenderableWidget(Button.builder(Component.translatable("menu.multiplayer"),
            b -> this.minecraft.gui.setScreen(new JoinMultiplayerScreen(this)))
            .bounds(x, y + 60, bw, 24).build());
        addRenderableWidget(Button.builder(Component.translatable("menu.online"),
            b -> this.minecraft.gui.setScreen(new RealmsMainScreen(this)))
            .bounds(x, y + 90, bw, 24).build());
        int half = (bw - 6) / 2;
        addRenderableWidget(Button.builder(Component.translatable("menu.options"),
            b -> this.minecraft.gui.setScreen(new OptionsScreen(this, this.minecraft.options)))
            .bounds(x, y + 120, half, 22).build());
        addRenderableWidget(Button.builder(Component.translatable("menu.quit"),
            b -> this.minecraft.stop())
            .bounds(x + half + 6, y + 120, half, 22).build());
        addRenderableWidget(Button.builder(Component.literal("Ecrã clássico (F7)"),
            b -> CaoAtrevidoHud.openClassicTitle(this.minecraft))
            .bounds(10, this.height - 32, 132, 22).build());
    }

    @Override
    public void extractBackground(GuiGraphicsExtractor ctx, int mouseX, int mouseY, float partialTick) {
        // wallpaper próprio desenhado em extractRenderState()
    }

    @Override
    public boolean isPauseScreen() {
        return false;
    }

    @Override
    public boolean shouldCloseOnEsc() {
        return false;
    }

    private void panel(GuiGraphicsExtractor ctx, int x1, int y1, int x2, int y2) {
        ctx.fill(x1, y1, x2, y2, 0xB30A1224);
        ctx.fill(x1, y1, x2, y1 + 1, 0xCCFFD166);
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

    /** Wallpaper rotativo: tema atual com fade para o seguinte no fim do ciclo. */
    private void wallpaper(GuiGraphicsExtractor ctx, long now) {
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
        // nome do tema + pontos de progresso
        String name = "Wallpaper: " + THEMES[idx][0];
        ctx.text(this.font, name, this.width - 12 - this.font.width(name), this.height - 28, SOFT, true);
        for (int i = 0; i < THEMES.length; i++) {
            int dx = this.width - 12 - (THEMES.length - i) * 10;
            ctx.fill(dx, this.height - 14, dx + 6, this.height - 8, i == idx ? GOLD : 0x88FFFFFF);
        }
    }

    private void drawTheme(GuiGraphicsExtractor ctx, int idx, long now, float alpha) {
        Object[] th = THEMES[idx];
        int top = (Integer) th[1], bottom = (Integer) th[2];
        int block = (Integer) th[3], blockTop = (Integer) th[4];
        int a = (int) (alpha * 255) << 24;
        for (int i = 0; i < 16; i++) {
            int y1 = this.height * i / 16;
            int y2 = this.height * (i + 1) / 16;
            ctx.fill(0, y1, this.width, y2, (mix(top, bottom, i / 15f) & 0x00FFFFFF) | a);
        }
        // astro (sol/lua) a atravessar devagar
        int astroX = (int) ((now / 240L + idx * 180) % Math.max(1, this.width + 120)) - 60;
        int astroY = 46 + idx * 9;
        int astro = "lua".equals(th[5]) ? 0xFFF4F1DE : 0xFFFFD166;
        ctx.fill(astroX, astroY, astroX + 34, astroY + 34, (astro & 0x00FFFFFF) | a);
        ctx.fill(astroX + 5, astroY + 5, astroX + 29, astroY + 29, (0xFFFFFF & 0x00FFFFFF) | ((int) (alpha * 90) << 24));
        // blocos voxel no horizonte (semente por tema)
        Random rnd = new Random(20261223L + idx * 977L);
        for (int i = 0; i < 42; i++) {
            int bw = 24 + rnd.nextInt(70);
            int bh = 18 + rnd.nextInt(110);
            int x = rnd.nextInt(Math.max(1, this.width));
            ctx.fill(x, this.height - bh, x + bw, this.height, (block & 0x00FFFFFF) | ((int) (alpha * 204) << 24));
            ctx.fill(x, this.height - bh, x + bw, this.height - bh + 5, (blockTop & 0x00FFFFFF) | ((int) (alpha * 204) << 24));
        }
        // estrelas / neve de Natal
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
    public void extractRenderState(GuiGraphicsExtractor ctx, int mouseX, int mouseY, float partialTick) {
        long now = System.currentTimeMillis();
        wallpaper(ctx, now);

        int cx = this.width / 2;
        int menuY = Math.max(96, this.height / 2 - 52);
        panel(ctx, 12, 10, this.width - 12, 34);
        ctx.text(this.font, "C_A LAUNCHER · dentro do jogo", 22, 18, GOLD, true);
        String ver = this.minecraft.getLaunchedVersion() + " · Fabric";
        ctx.text(this.font, ver, this.width - 22 - this.font.width(ver), 18, SOFT, true);
        ctx.pose().pushMatrix();
        ctx.pose().translate(cx, menuY - 58);
        ctx.pose().scale(3.2f, 3.2f);
        ctx.centeredText(this.font, "C_A", 0, 0, GOLD);
        ctx.pose().popMatrix();
        ctx.centeredText(this.font, "C A O _ A T R E V I D O", cx, menuY - 24, WHITE);

        if (this.width >= 760) {
            int py = menuY;
            panel(ctx, 24, py, 214, py + 112);
            try {
                PlayerFaceExtractor.extractRenderState(ctx,
                    this.minecraft.getSkinManager().createLookup(this.minecraft.getGameProfile(), false).get(),
                    36, py + 12, 36);
            } catch (Exception ignored) { }
            String name = this.minecraft.getUser().getName();
            ctx.text(this.font, name, 82, py + 16, WHITE, true);
            ctx.text(this.font, "conta do jogo", 82, py + 29, SOFT, true);
            ctx.text(this.font, "★ HUD Cao_Atrevido", 36, py + 60, GOLD, true);
            ctx.text(this.font, "FPS · XYZ · keystrokes", 36, py + 74, SOFT, true);
            ctx.text(this.font, "F6 HUD · F7 ecrã clássico", 36, py + 92, SOFT, true);

            int rx = this.width - 214;
            panel(ctx, rx, py, this.width - 24, py + 112);
            ctx.text(this.font, "NOVO NO C_A", rx + 12, py + 10, GOLD, true);
            boolean christmas = LocalDate.now().getMonthValue() == 12;
            String[] news = {"Wallpaper rotativo", "Ecrã inicial C_A", "Botões de vidro",
                christmas ? "Neve de Natal" : "Efeitos da estação", "HUD Cao_Atrevido"};
            for (int i = 0; i < news.length; i++) {
                ctx.text(this.font, "• " + news[i], rx + 12, py + 28 + i * 15, WHITE, true);
            }
        }
        ctx.centeredText(this.font,
            "C_A Studios · ecrã original, funções do jogo", cx, this.height - 18, SOFT);
        super.extractRenderState(ctx, mouseX, mouseY, partialTick);
    }
}
