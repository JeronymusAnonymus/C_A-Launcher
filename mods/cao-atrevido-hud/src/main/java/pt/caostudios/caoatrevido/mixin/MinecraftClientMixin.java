package pt.caostudios.caoatrevido.mixin;

import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.screen.Screen;
import net.minecraft.client.gui.screen.TitleScreen;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
import pt.caostudios.caoatrevido.CaTitleScreen;
import pt.caostudios.caoatrevido.CaoAtrevidoHud;

/** Troca o ecrã inicial clássico pelo ecrã C_A (F7 volta ao clássico). */
@Mixin(MinecraftClient.class)
public class MinecraftClientMixin {
    @Inject(method = "setScreen", at = @At("HEAD"), cancellable = true)
    private void caoTitleScreen(Screen screen, CallbackInfo ci) {
        if (screen instanceof TitleScreen) {
            if (CaoAtrevidoHud.bypassTitleOnce) {
                CaoAtrevidoHud.bypassTitleOnce = false;
                return;
            }
            if (CaoAtrevidoHud.titleEnabled) {
                ci.cancel();
                ((MinecraftClient) (Object) this).setScreen(new CaTitleScreen());
            }
        }
    }
}
