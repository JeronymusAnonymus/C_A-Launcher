import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import launcher as L


class ConfigTest(unittest.TestCase):
    def test_roundtrip_and_clamp(self):
        with tempfile.TemporaryDirectory() as td:
            path = Path(td) / "config.json"
            L.save_config({"username": "Cao_Atrevido", "ram_gb": 99,
                           "version": "1.21.4", "launcher": "Lunar Client",
                           "java_args": "-Xmx8G"}, path)
            cfg = L.load_config(path)
            self.assertEqual(cfg["username"], "Cao_Atrevido")
            self.assertEqual(cfg["ram_gb"], 32)
            self.assertEqual(cfg["version"], "1.21.4")

    def test_missing_config_defaults(self):
        cfg = L.load_config(Path("/nonexistent-dir-xyz/config.json"))
        self.assertEqual(cfg["username"], "Cao_Atrevido")
        self.assertEqual(cfg["ram_gb"], 4)

    def test_ram_args(self):
        self.assertEqual(L.java_args_for_ram(4), "-Xms2G -Xmx4G")
        self.assertEqual(L.java_args_for_ram(0), "-Xms1G -Xmx1G")


class DetectionTest(unittest.TestCase):
    def test_detect_linux(self):
        found = L.detect_launchers(
            system="Linux", home_dir=Path("/home/teste"),
            exists=lambda p: str(p).endswith(".lunarclient/lunarclient")
            or str(p) == "/usr/bin/minecraft-launcher")
        names = [f["name"] for f in found]
        self.assertIn("Minecraft (oficial)", names)
        self.assertIn("Lunar Client", names)
        self.assertTrue(next(f for f in found
                             if f["name"].startswith("Minecraft"))["official"])

    def test_detect_none(self):
        # exists=False everywhere; PATH lookup may still find real binaries
        found = L.detect_launchers(system="Windows", home_dir=Path("C:/Users/x"),
                                   exists=lambda p: False)
        self.assertEqual(found, [])

    def test_versions_and_mods(self):
        with tempfile.TemporaryDirectory() as td:
            mc = Path(td)
            (mc / "versions" / "1.21.4").mkdir(parents=True)
            (mc / "versions" / "1.21.4" / "1.21.4.json").write_text("{}")
            (mc / "versions" / "lixo").mkdir()
            (mc / "mods").mkdir()
            (mc / "mods" / "sodium.jar").write_bytes(b"x")
            (mc / "mods" / "nota.txt").write_text("x")
            self.assertEqual(L.installed_versions(mc), ["1.21.4"])
            self.assertEqual(L.list_mods(mc), ["sodium.jar"])


class JavaTest(unittest.TestCase):
    def test_parse(self):
        self.assertEqual(L.parse_java_version(
            'openjdk version "21.0.5" 2024-10-15'), "21.0.5")
        self.assertEqual(L.parse_java_version(
            'java version "1.8.0_431"'), "1.8.0_431")
        self.assertIsNone(L.parse_java_version("nada"))


class LaunchTest(unittest.TestCase):
    def test_commands(self):
        self.assertEqual(L.launch_command({"path": "/x/Minecraft.app"}, "Darwin"),
                         ["open", "-a", "/x/Minecraft.app"])
        cmd = L.launch_command({"path": "/x/TLauncher.jar"}, "Linux")
        self.assertEqual(cmd[1:], ["-jar", "/x/TLauncher.jar"])
        self.assertEqual(L.launch_command({"path": "/usr/bin/lunarclient"}, "Linux"),
                         ["/usr/bin/lunarclient"])

    def test_skin_rejects_non_png(self):
        class Resp:
            def read(self):
                return b"not a png"
            def __enter__(self):
                return self
            def __exit__(self, *a):
                return False
        self.assertIsNone(L.fetch_skin_png("Cao_Atrevido", opener=lambda *a, **k: Resp()))


if __name__ == "__main__":
    unittest.main()


class WebPwaTest(unittest.TestCase):
    def test_pwa_files_and_responsive(self):
        site = Path(__file__).resolve().parent.parent / "site"
        html = (site / "index.html").read_text(encoding="utf-8")
        self.assertIn('name="viewport"', html)
        self.assertIn("@media (max-width:640px)", html)   # phone
        self.assertIn("@media (max-width:900px)", html)   # tablet
        self.assertIn("contas offline", html.lower())
        self.assertIn("localStorage", html)
        manifest = json.loads((site / "manifest.webmanifest").read_text())
        self.assertEqual(manifest["display"], "standalone")
        self.assertIn("ca-launcher-v2", (site / "sw.js").read_text())
        self.assertTrue((site / "icon.svg").exists())

    def test_offline_accounts_config(self):
        with tempfile.TemporaryDirectory() as td:
            path = Path(td) / "config.json"
            L.save_config({"username": "Amigo", "accounts": ["Cao_Atrevido", "Amigo"]}, path)
            cfg = L.load_config(path)
            self.assertEqual(cfg["accounts"], ["Cao_Atrevido", "Amigo"])


class LiquidGlassTest(unittest.TestCase):
    def test_default_theme_liquid_glass(self):
        self.assertEqual(L.DEFAULT_THEME, "liquid-glass")
        self.assertEqual(L.DEFAULT_CONFIG["theme"], "liquid-glass")
        self.assertIn("rim", L.LIQUID_GLASS)
        cfg = L.load_config(Path("/nonexistent/x.json"))
        self.assertEqual(cfg["theme"], "liquid-glass")
    def test_pwa_liquid_glass_css(self):
        html = (Path(__file__).resolve().parents[1] / "site/index.html").read_text()
        self.assertIn("backdrop-filter:blur", html)
        self.assertIn("Liquid Glass por defeito", html)
        self.assertIn("border-radius:999px", html)


import hashlib, io, zipfile as _zip
class _Resp:
    def __init__(self, data): self._d = data
    def read(self): return self._d
    def __enter__(self): return self
    def __exit__(self, *a): return False

class EngineTest(unittest.TestCase):
    def _mock(self):
        client = b"client-jar"; lib = b"lib-jar"; asset = b"asset-bytes"
        ah = hashlib.sha1(asset).hexdigest()
        index = {"objects": {"minecraft/lang/pt_pt.json": {"hash": ah, "size": len(asset)}}}
        index_b = json.dumps(index).encode()
        meta = {"id": "1.21.4", "type": "release", "mainClass": "net.minecraft.client.main.Main",
                "assetIndex": {"id": "17", "url": "https://x/index.json",
                               "sha1": hashlib.sha1(index_b).hexdigest()},
                "downloads": {"client": {"url": "https://x/client.jar",
                                         "sha1": hashlib.sha1(client).hexdigest()}},
                "libraries": [{"name": "org.lwjgl:lwjgl:3",
                               "downloads": {"artifact": {"path": "org/lwjgl/lwjgl/3/lwjgl-3.jar",
                                   "url": "https://x/lib.jar", "sha1": hashlib.sha1(lib).hexdigest()}}},
                              {"name": "win:only:1", "rules": [{"action": "allow", "os": {"name": "windows"}}],
                               "downloads": {"artifact": {"path": "win.jar", "url": "https://x/win.jar", "sha1": "0"*40}}}],
                "arguments": {"jvm": ["-Djava.library.path=${natives_directory}", "-cp", "${classpath}"],
                              "game": ["--username", "${auth_player_name}", "--version", "${version_name}",
                                       "--gameDir", "${game_directory}", "--assetsDir", "${assets_root}",
                                       "--assetIndex", "${assets_index_name}", "--uuid", "${auth_uuid}",
                                       "--accessToken", "${auth_access_token}", "--userType", "${user_type}"]}}
        manifest = {"versions": [{"id": "1.21.4", "type": "release", "url": "https://x/1.21.4.json"}]}
        files = {"https://x/1.21.4.json": json.dumps(meta).encode(), "https://x/client.jar": client,
                 "https://x/lib.jar": lib, "https://x/index.json": index_b,
                 f"https://resources.download.minecraft.net/{ah[:2]}/{ah}": asset,
                 L.PISTON_MANIFEST: json.dumps(manifest).encode()}
        def opener(req, timeout=30):
            return _Resp(files[req.full_url])
        return opener
    def test_install_and_launch_offline(self):
        with tempfile.TemporaryDirectory() as td:
            mc = Path(td)
            result = L.install_version("1.21.4", mc, opener=self._mock())
            self.assertEqual(result["libraries"], 1)
            self.assertTrue((mc / "versions/1.21.4/1.21.4.jar").exists())
            self.assertTrue(list((mc / "assets/objects").rglob("*")))
            cmd = L.build_launch_command("1.21.4", "Cao_Atrevido", mc, ram_gb=4, java="java")
            joined = " ".join(cmd)
            self.assertIn("net.minecraft.client.main.Main", cmd)
            self.assertIn("Cao_Atrevido", cmd); self.assertIn(L.offline_uuid("Cao_Atrevido"), cmd)
            self.assertIn("--accessToken 0", joined); self.assertIn("-Xmx4G", cmd)
            self.assertNotIn("${", joined)
    def test_offline_uuid_stable(self):
        self.assertEqual(L.offline_uuid("Cao_Atrevido"), L.offline_uuid("Cao_Atrevido"))
        self.assertEqual(L.offline_uuid("Steve")[14], "3")
    def test_fabric_profile_merge_and_detect(self):
        with tempfile.TemporaryDirectory() as td:
            mc = Path(td)
            L.install_version("1.21.4", mc, opener=self._mock())
            fab = {"id": "fabric-loader-0.16-1.21.4", "inheritsFrom": "1.21.4",
                   "mainClass": "net.fabricmc.loader.impl.launch.knot.KnotClient",
                   "libraries": [{"name": "net.fabricmc:fabric-loader:0.16",
                                  "downloads": {"artifact": {"path": "net/fabricmc/fabric-loader/0.16/fabric-loader-0.16.jar",
                                      "url": "https://x/lib.jar", "sha1": hashlib.sha1(b"lib-jar").hexdigest()}}}],
                   "arguments": {"game": []}}
            path = L.version_json_path(mc, fab["id"]); path.parent.mkdir(parents=True)
            path.write_text(json.dumps(fab))
            profiles = {p["id"]: p["type"] for p in L.detect_profiles(mc)}
            self.assertEqual(profiles[fab["id"]], "fabric")
            cmd = L.build_launch_command(fab["id"], "Cao_Atrevido", mc, java="java")
            self.assertIn("net.fabricmc.loader.impl.launch.knot.KnotClient", cmd)
            self.assertIn("fabric-loader-0.16.jar", " ".join(cmd))
    def test_ca_mods_install(self):
        with tempfile.TemporaryDirectory() as td:
            mc = Path(td); (mc / "saves/MeuMundo").mkdir(parents=True)
            dest = L.install_ca_mod("ca-starter", mc)
            self.assertEqual(dest.parent, mc / "saves/MeuMundo/datapacks")
            with _zip.ZipFile(dest) as zf:
                self.assertIn("pack.mcmeta", zf.namelist())
            dest2 = L.install_ca_mod("ca-liquid-glass-rp", mc)
            self.assertEqual(dest2.parent, mc / "resourcepacks")
            self.assertEqual(len(L.ca_mods_catalog()), 3)
