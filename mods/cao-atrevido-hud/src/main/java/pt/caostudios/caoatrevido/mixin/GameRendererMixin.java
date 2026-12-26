package pt.caostudios.caoatrevido.mixin;

import net.minecraft.client.render.Camera;
import net.minecraft.client.render.GameRenderer;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;
import pt.caostudios.caoatrevido.CaoAtrevidoHud;

/** Zoom Cao_Atrevido: manter C reduz o FOV suavemente (fator fixo simples). */
@Mixin(GameRenderer.class)
public class GameRendererMixin {
    // require=0: nas versões novas o getFov saiu do GameRenderer para a
    // Camera (ver CameraMixin); sem isto o mixin rebentava ao arrancar.
    @Inject(method = "getFov", at = @At("RETURN"), cancellable = true, require = 0)
    private void caoAtrevidoZoom(Camera camera, float tickDelta, boolean changingFov,
                                 CallbackInfoReturnable<Float> cir) {
        if (CaoAtrevidoHud.zooming) cir.setReturnValue(cir.getReturnValue() * 0.35f);
    }
}
