package pt.caostudios.caoatrevido;

import net.fabricmc.loader.api.FabricLoader;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.texture.NativeImage;
import net.minecraft.client.texture.NativeImageBackedTexture;
import net.minecraft.util.Identifier;

import java.io.InputStream;
import java.util.function.Supplier;
import java.nio.file.Files;
import java.nio.file.Path;

/**
 * Capa personalizada Cao_Atrevido: textura 64x32 desenhada no C_A Launcher
 * (config/cao-cape.png), registada como textura dinâmica e renderizada
 * pelo renderer vanilla de capas no jogador local. Não é capa oficial
 * Mojang: outros só a veem com o mesmo mod + textura.
 */
public final class CaCape {
    public static final Identifier CAPE_ID = Identifier.tryParse("cao_atrevido_hud:cape");
    public static volatile boolean enabled = false;
    private static volatile boolean loaded = false;

    private CaCape() {}

    public static Path capePng() {
        return FabricLoader.getInstance().getConfigDir().resolve("cao-cape.png");
    }

    public static Path capeJson() {
        return FabricLoader.getInstance().getConfigDir().resolve("cao-cape.json");
    }

    /** Carrega (uma vez) a textura da capa, se existir e estiver ativa. */
    public static synchronized void ensureLoaded() {
        if (loaded) return;
        loaded = true;
        try {
            if (!Files.exists(capePng())) return;
            String json = Files.exists(capeJson()) ? Files.readString(capeJson()) : "";
            if (json.contains("\"enabled\": false")) return;
            MinecraftClient client = MinecraftClient.getInstance();
            if (client == null) { loaded = false; return; }
            try (InputStream in = Files.newInputStream(capePng())) {
                NativeImage image = NativeImage.read(in);
                client.getTextureManager().registerTexture(CAPE_ID, makeTexture(image));
            }
            enabled = true;
        } catch (Exception ignored) {
            enabled = false;
        }
    }

    /** Construtor muda entre versoes: (NativeImage) ou (Supplier<String>, NativeImage). */
    private static NativeImageBackedTexture makeTexture(NativeImage image) throws Exception {
        for (java.lang.reflect.Constructor<?> c : NativeImageBackedTexture.class.getConstructors()) {
            Class<?>[] t = c.getParameterTypes();
            if (t.length == 1 && t[0] == NativeImage.class) {
                return (NativeImageBackedTexture) c.newInstance(image);
            }
            if (t.length == 2 && t[1] == NativeImage.class) {
                Supplier<String> name = () -> "cao_atrevido_hud:cape";
                return (NativeImageBackedTexture) c.newInstance(name, image);
            }
        }
        throw new IllegalStateException("NativeImageBackedTexture API desconhecida");
    }
}
