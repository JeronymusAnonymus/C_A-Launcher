package pt.caostudios.caoatrevido.mixin;

import net.minecraft.client.render.Camera;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;
import pt.caostudios.caoatrevido.CaoAtrevidoHud;

import java.lang.reflect.Method;

/**
 * Zoom Cao_Atrevido nas versões novas, onde o FOV vive na Camera
 * (Camera.getFov()) em vez do GameRenderer. require=0: nas versões
 * antigas este método não existe e quem trata é o GameRendererMixin.
 * Se as duas existirem na mesma versão, só o GameRendererMixin aplica
 * (senão o zoom era aplicado duas vezes).
 */
@Mixin(Camera.class)
public class CameraMixin {
    private static Boolean gameRendererHasGetFov;

    @Inject(method = "getFov", at = @At("RETURN"), cancellable = true, require = 0)
    private void caoAtrevidoZoom(CallbackInfoReturnable<Float> cir) {
        if (!CaoAtrevidoHud.zooming || gameRendererHasGetFov()) return;
        cir.setReturnValue(cir.getReturnValue() * 0.35f);
    }

    private static boolean gameRendererHasGetFov() {
        if (gameRendererHasGetFov == null) {
            boolean found = false;
            try {
                Class<?> renderer = Class.forName("net.minecraft.client.render.GameRenderer");
                for (Method m : renderer.getDeclaredMethods()) {
                    if (m.getName().equals("getFov")) { found = true; break; }
                }
            } catch (Exception ignored) {
                // sem GameRenderer conhecido: aplica aqui
            }
            gameRendererHasGetFov = found;
        }
        return gameRendererHasGetFov;
    }
}
