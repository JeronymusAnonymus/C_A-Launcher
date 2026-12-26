package pt.caostudios.caoatrevido.mixin;

import net.minecraft.client.MinecraftClient;
import net.minecraft.client.network.AbstractClientPlayerEntity;
import net.minecraft.util.Identifier;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;
import pt.caostudios.caoatrevido.CaCape;

import java.lang.reflect.Constructor;
import java.lang.reflect.RecordComponent;

/**
 * Dá ao jogador local a capa desenhada no C_A Launcher.
 *
 * A API de skins mudou em 1.21.9: getSkinTextures()/SkinTextures
 * (texture, textureUrl, cape, elytraTexture, model, secure) passou a
 * getSkin()/PlayerSkin (body, cape, elytra, model, secure), com a capa
 * a ser um ClientAsset em vez de um Identifier. Para o mesmo fonte
 * compilar nas duas eras, o record é copiado por reflexão: a capa é o
 * componente de índice 2 nas duas, e constrói-se o valor certo para o
 * tipo desse componente. require=0 porque só um dos dois métodos
 * existe em cada versão. Qualquer falha deixa a skin normal (a capa
 * nunca pode rebentar o jogo).
 */
@Mixin(AbstractClientPlayerEntity.class)
public class AbstractClientPlayerMixin {
    @Inject(method = { "getSkinTextures", "getSkin" }, at = @At("RETURN"),
            cancellable = true, require = 0)
    private void caoCape(CallbackInfoReturnable<Object> cir) {
        try {
            CaCape.ensureLoaded();
            if (!CaCape.enabled) return;
            MinecraftClient client = MinecraftClient.getInstance();
            if (client == null || client.player == null) return;
            AbstractClientPlayerEntity self = (AbstractClientPlayerEntity) (Object) this;
            if (!self.getUuid().equals(client.player.getUuid())) return;
            Object old = cir.getReturnValue();
            if (old == null || !old.getClass().isRecord()) return;
            RecordComponent[] components = old.getClass().getRecordComponents();
            if (components.length < 3) return;
            Class<?>[] types = new Class<?>[components.length];
            Object[] values = new Object[components.length];
            for (int i = 0; i < components.length; i++) {
                types[i] = components[i].getType();
                values[i] = components[i].getAccessor().invoke(old);
            }
            values[2] = capeValue(types[2]);
            Constructor<?> ctor = old.getClass().getDeclaredConstructor(types);
            ctor.setAccessible(true);
            cir.setReturnValue(ctor.newInstance(values));
        } catch (Exception ignored) {
            // capa opcional: em caso de API inesperada fica a skin normal
        }
    }

    /** Identifier nas versões antigas; ClientAsset.ResourceTexture nas novas. */
    private static Object capeValue(Class<?> type) throws Exception {
        if (type == Identifier.class) return CaCape.CAPE_ID;
        // o componente pode ser a interface ClientAsset.Texture; a classe
        // concreta ResourceTexture vive ao lado dela dentro de ClientAsset
        String[] candidates = { type.getName(),
            type.getName().substring(0, Math.max(0, type.getName().lastIndexOf('$')))
                + "$ResourceTexture" };
        Exception last = null;
        for (String name : candidates) {
            try {
                Constructor<?> ctor = Class.forName(name)
                    .getDeclaredConstructor(Identifier.class);
                ctor.setAccessible(true);
                return ctor.newInstance(CaCape.CAPE_ID);
            } catch (Exception e) {
                last = e;
            }
        }
        throw last;
    }
}
