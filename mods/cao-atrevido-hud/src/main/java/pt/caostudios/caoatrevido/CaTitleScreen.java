package pt.caostudios.caoatrevido;

import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.gui.PlayerSkinDrawer;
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
 * Ecrã inicial C_A — desenho original C_A Studios (vidro escuro + dourado),
 * dentro do jogo. Os botões chamam exatamente os ecrãs normais do jogo:
 * um jogador, multijogador, Realms, opções e sair.
 */
public class CaTitleScreen extends Screen {
    private static final int GOLD = 0xFFFFD166;
    private static final int WHITE = 0xFFFFFFFF;
    private static final int SOFT = 0xFFC7D8F0;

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
        addDrawableChild(ButtonWidget.builder(Text.translatable("menu.multiplayer"),
            b -> this.client.setScreen(new MultiplayerScreen(this)))
            .dimensions(x, y + 30, bw, 24).build());
        addDrawableChild(ButtonWidget.builder(Text.translatable("menu.online"),
            b -> this.client.setScreen(new RealmsMainScreen(this)))
            .dimensions(x, y + 60, bw, 24).build());
        int half = (bw - 6) / 2;
        addDrawableChild(ButtonWidget.builder(Text.translatable("menu.options"),
            b -> this.client.setScreen(new OptionsScreen(this, this.client.options)))
            .dimensions(x, y + 90, half, 22).build());
        addDrawableChild(ButtonWidget.builder(Text.translatable("menu.quit"),
            b -> this.client.scheduleStop())
            .dimensions(x + half + 6, y + 90, half, 22).build());
        addDrawableChild(ButtonWidget.builder(Text.literal("Ecrã clássico (F7)"),
            b -> CaoAtrevidoHud.openClassicTitle(this.client))
            .dimensions(10, this.height - 32, 132, 22).build());
    }

    @Override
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

    @Override
    public void render(DrawContext ctx, int mouseX, int mouseY, float delta) {
        // céu em faixas (gradiente simples, arte original)
        for (int i = 0; i < 16; i++) {
            int y1 = this.height * i / 16;
            int y2 = this.height * (i + 1) / 16;
            int r = 8 + i * 2, g = 14 + i * 3, b = 44 - i;
            ctx.fill(0, y1, this.width, y2, 0xFF000000 | (r << 16) | (g << 8) | b);
        }
        // blocos voxel originais no horizonte
        Random rnd = new Random(20261223L);
        for (int i = 0; i < 42; i++) {
            int bw = 24 + rnd.nextInt(70);
            int bh = 18 + rnd.nextInt(110);
            int x = rnd.nextInt(Math.max(1, this.width));
            ctx.fill(x, this.height - bh, x + bw, this.height, 0xCC123B32);
            ctx.fill(x, this.height - bh, x + bw, this.height - bh + 5, 0xCC2E7D52);
        }
        // neve no Natal / estrelas no resto do ano
        boolean christmas = LocalDate.now().getMonthValue() == 12;
        long t = System.currentTimeMillis();
        Random stars = new Random(7L);
        for (int i = 0; i < 70; i++) {
            int sx = stars.nextInt(Math.max(1, this.width));
            int sy = stars.nextInt(Math.max(1, this.height * 2 / 3));
            if (christmas) sy = (int) ((sy + t / 30 + i * 37) % Math.max(1, this.height));
            ctx.fill(sx, sy, sx + 2, sy + 2, christmas ? 0xDDFFFFFF : 0x88FFFFFF);
        }

        int cx = this.width / 2;
        int menuY = Math.max(96, this.height / 2 - 52);
        // barra superior
        panel(ctx, 12, 10, this.width - 12, 34);
        ctx.drawTextWithShadow(this.textRenderer, "C_A LAUNCHER · dentro do jogo", 22, 18, GOLD);
        String ver = this.client.getGameVersion() + " · Fabric";
        ctx.drawTextWithShadow(this.textRenderer, ver,
            this.width - 22 - this.textRenderer.getWidth(ver), 18, SOFT);
        // logótipo original
        ctx.getMatrices().push();
        ctx.getMatrices().translate(cx, menuY - 58, 0);
        ctx.getMatrices().scale(3.2f, 3.2f, 1f);
        ctx.drawCenteredTextWithShadow(this.textRenderer, "C_A", 0, 0, GOLD);
        ctx.getMatrices().pop();
        ctx.drawCenteredTextWithShadow(this.textRenderer, "C A O _ A T R E V I D O", cx, menuY - 24, WHITE);

        // cartões laterais só se houver espaço
        if (this.width >= 760) {
            int py = menuY;
            panel(ctx, 24, py, 214, py + 112);
            try {
                PlayerSkinDrawer.draw(ctx,
                    this.client.getSkinProvider().getSkinTextures(this.client.getGameProfile()),
                    36, py + 12, 36);
            } catch (Exception ignored) { }
            String name = this.client.getSession().getUsername();
            ctx.drawTextWithShadow(this.textRenderer, name, 82, py + 16, WHITE);
            ctx.drawTextWithShadow(this.textRenderer, "conta do jogo", 82, py + 29, SOFT);
            ctx.drawTextWithShadow(this.textRenderer, "★ HUD Cao_Atrevido", 36, py + 60, GOLD);
            ctx.drawTextWithShadow(this.textRenderer, "FPS · XYZ · keystrokes", 36, py + 74, SOFT);
            ctx.drawTextWithShadow(this.textRenderer, "F6 HUD · F7 ecrã clássico", 36, py + 92, SOFT);

            int rx = this.width - 214;
            panel(ctx, rx, py, this.width - 24, py + 112);
            ctx.drawTextWithShadow(this.textRenderer, "NOVO NO C_A", rx + 12, py + 10, GOLD);
            String[] news = {"Ecrã inicial C_A", "Botões de vidro", "Perfil + skin",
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
