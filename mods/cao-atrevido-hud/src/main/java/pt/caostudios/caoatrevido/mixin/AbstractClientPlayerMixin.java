package pt.caostudios.caoatrevido.mixin;

import net.minecraft.client.MinecraftClient;
import net.minecraft.client.network.AbstractClientPlayerEntity;
import net.minecraft.client.util.SkinTextures;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;
import pt.caostudios.caoatrevido.CaCape;

/** Dá ao jogador local a capa desenhada no C_A Launcher. */
@Mixin(AbstractClientPlayerEntity.class)
public class AbstractClientPlayerMixin {
    @Inject(method = "getSkinTextures", at = @At("RETURN"), cancellable = true)
    private void caoCape(CallbackInfoReturnable<SkinTextures> cir) {
        CaCape.ensureLoaded();
        if (!CaCape.enabled) return;
        MinecraftClient client = MinecraftClient.getInstance();
        if (client == null || client.player == null) return;
        AbstractClientPlayerEntity self = (AbstractClientPlayerEntity) (Object) this;
        if (!self.getUuid().equals(client.player.getUuid())) return;
        SkinTextures old = cir.getReturnValue();
        if (old == null) return;
        cir.setReturnValue(new SkinTextures(
            old.texture(), old.textureUrl(), CaCape.CAPE_ID,
            old.elytraTexture(), old.model(), old.secure()));
    }
}
