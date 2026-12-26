package pt.caostudios.caoatrevido.mixin;

import net.minecraft.client.Minecraft;
import net.minecraft.client.player.AbstractClientPlayer;
import net.minecraft.core.ClientAsset;
import net.minecraft.world.entity.player.PlayerSkin;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;
import pt.caostudios.caoatrevido.CaCape;

/** Dá ao jogador local a capa desenhada no C_A Launcher (26.x). */
@Mixin(AbstractClientPlayer.class)
public class AbstractClientPlayerMixin {
    @Inject(method = "getSkin", at = @At("RETURN"), cancellable = true)
    private void caoCape(CallbackInfoReturnable<PlayerSkin> cir) {
        CaCape.ensureLoaded();
        if (!CaCape.enabled) return;
        Minecraft client = Minecraft.getInstance();
        if (client == null || client.player == null) return;
        AbstractClientPlayer self = (AbstractClientPlayer) (Object) this;
        if (!self.getUUID().equals(client.player.getUUID())) return;
        PlayerSkin old = cir.getReturnValue();
        if (old == null) return;
        cir.setReturnValue(new PlayerSkin(
            old.body(), new ClientAsset.ResourceTexture(CaCape.CAPE_ID),
            old.elytra(), old.model(), old.secure()));
    }
}
