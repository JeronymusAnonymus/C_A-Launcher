package pt.caostudios.caoatrevido.mixin;

import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.Gui;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.gui.screens.TitleScreen;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
import pt.caostudios.caoatrevido.CaTitleScreen;
import pt.caostudios.caoatrevido.CaoAtrevidoHud;

/** Troca o ecrã inicial clássico pelo ecrã C_A (26.x, Gui.setScreen). */
@Mixin(Gui.class)
public class MinecraftMixin {
    @Inject(method = "setScreen", at = @At("HEAD"), cancellable = true)
    private void caoTitleScreen(Screen screen, CallbackInfo ci) {
        if (screen instanceof TitleScreen) {
            if (CaoAtrevidoHud.bypassTitleOnce) {
                CaoAtrevidoHud.bypassTitleOnce = false;
                return;
            }
            if (CaoAtrevidoHud.titleEnabled) {
                ci.cancel();
                ((Gui) (Object) this).setScreen(new CaTitleScreen());
            }
        }
    }
}
