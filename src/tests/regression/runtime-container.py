"""Exercise the runtime transition without contacting Docker."""
import json
import runpy
import unittest
from pathlib import Path
from unittest.mock import patch

SCRIPT = Path(__file__).resolve().parents[2] / "scripts/runtime-container.py"


class RuntimeTest(unittest.TestCase):
    def setUp(self):
        self.config = {"WorkingDir": "/work", "Cmd": ["npm", "run", "docker-start"],
                       "User": "node", "Env": ["JWT_KEY=" + "a" * 32]}
        self.mutations = []

    def run_runtime(self, *options, fail=False):
        def docker(argv, **kwargs):
            _, op, *args = argv
            if op == "inspect":
                return json.dumps([{
                    "Id": "old", "Image": "same", "State": {"Running": False},
                    "Config": self.config, "Mounts": [],
                    "HostConfig": {"NetworkMode": "private", "RestartPolicy": {"Name": "no"}},
                    "NetworkSettings": {"Networks": {"private": {}}}
                }])
            if op == "image":
                return '[{"Config": {}}]'
            self.mutations.append([op, *args])
            if op == "create":
                env = Path(args[args.index("--env-file") + 1]).read_text().splitlines()
                self.assertIn("NODE_ENV=production", env)
                self.assertIn(self.config["Env"][0], env)
                self.assertEqual(args[-3:], ["same", "node", "build/index.js"])
                if fail:
                    raise RuntimeError("create failed")
            return ""

        argv = [str(SCRIPT), "--container", "web", "--image", "same", "--docker", "docker", *options]
        with patch("sys.argv", argv), patch("subprocess.check_output", docker):
            runpy.run_path(str(SCRIPT), run_name="__main__")

    def test_only_explicit_activation_replaces_legacy_command(self):
        self.run_runtime()
        self.run_runtime("--activate", "--check")
        self.assertFalse(self.mutations)
        self.run_runtime("--activate")
        self.assertEqual([m[0] for m in self.mutations], ["rename", "create"])
        self.config["Cmd"] = ["node", "build/index.js"]
        self.config["Env"].append("NODE_ENV=production")
        self.run_runtime("--activate")
        self.assertEqual(len(self.mutations), 2)

    def test_missing_key_stops_preflight(self):
        self.config["Env"] = []
        with self.assertRaisesRegex(SystemExit, "JWT_KEY"):
            self.run_runtime("--activate", "--check")
        self.assertFalse(self.mutations)

    def test_failed_creation_restores_original_name(self):
        with self.assertRaisesRegex(RuntimeError, "create failed"):
            self.run_runtime("--activate", fail=True)
        self.assertEqual(self.mutations[-1], ["rename", "web-runtime-backup-old", "web"])


if __name__ == "__main__":
    unittest.main()
