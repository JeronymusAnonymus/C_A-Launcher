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
        self.assertIn("ca-launcher-v1", (site / "sw.js").read_text())
        self.assertTrue((site / "icon.svg").exists())

    def test_offline_accounts_config(self):
        with tempfile.TemporaryDirectory() as td:
            path = Path(td) / "config.json"
            L.save_config({"username": "Amigo", "accounts": ["Cao_Atrevido", "Amigo"]}, path)
            cfg = L.load_config(path)
            self.assertEqual(cfg["accounts"], ["Cao_Atrevido", "Amigo"])
