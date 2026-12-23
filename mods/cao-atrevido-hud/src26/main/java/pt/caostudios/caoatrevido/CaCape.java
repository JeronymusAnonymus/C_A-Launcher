package pt.caostudios.caoatrevido;

import net.fabricmc.loader.api.FabricLoader;
import net.minecraft.client.Minecraft;
import net.minecraft.client.renderer.texture.ExternalTextureProvider;
import net.minecraft.client.renderer.texture.TextureResources;
import net.minecraft.resources.Identifier;
import com.mojang.blaze3d.platform.NativeImage;

import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;

/** Capa personalizada Cao_Atrevido (26.x, nomes Mojang). */
public final class CaCape {
    public static final Identifier CAPE_ID = Identifier.fromNamespaceAndPath("cao_atrevido_hud", "cape");
    public static volatile boolean enabled = false;
    private static volatile boolean loaded = false;

    private CaCape() {}

    public static Path capePng() {
        return FabricLoader.getInstance().getConfigDir().resolve("cao-cape.png");
    }

    public static Path capeJson() {
        return FabricLoader.getInstance().getConfigDir().resolve("cao-cape.json");
    }

    public static synchronized void ensureLoaded() {
        if (loaded) return;
        loaded = true;
        try {
            if (!Files.exists(capePng())) return;
            String json = Files.exists(capeJson()) ? Files.readString(capeJson()) : "";
            if (json.contains("\"enabled\": false")) return;
            Minecraft client = Minecraft.getInstance();
            if (client == null) { loaded = false; return; }
            try (InputStream in = Files.newInputStream(capePng())) {
                NativeImage image = NativeImage.read(in);
                TextureResources resources = TextureResources.from2dImage(() -> "Cao_Atrevido cape", image);
                client.getTextureManager().registerProvider(CAPE_ID, new ExternalTextureProvider(resources));
            }
            enabled = true;
        } catch (Exception ignored) {
            enabled = false;
        }
    }
}
