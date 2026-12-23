package pt.caostudios.caoatrevido.mixin;

import net.minecraft.client.Camera;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;
import pt.caostudios.caoatrevido.CaoAtrevidoHud;

/** Zoom Cao_Atrevido (26.x): manter C reduz o FOV da câmara. */
@Mixin(Camera.class)
public class GameRendererMixin {
    @Inject(method = "getFov", at = @At("RETURN"), cancellable = true)
    private void caoAtrevidoZoom(CallbackInfoReturnable<Float> cir) {
        if (CaoAtrevidoHud.zooming) cir.setReturnValue(cir.getReturnValue() * 0.35f);
    }
}
