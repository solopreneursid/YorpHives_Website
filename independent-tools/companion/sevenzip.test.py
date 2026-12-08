import importlib.util,pathlib,subprocess,shutil,tempfile,unittest,zipfile
from pathlib import Path
spec=importlib.util.spec_from_file_location('sevenzip',Path(__file__).with_name('sevenzip.py'));m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
class SevenZip(unittest.TestCase):
    def test_paths(self):
        for path in ('../evil','/absolute','a/../b','a\\b','C:x','a//b','__proto__/x'):
            with self.assertRaises(ValueError):m.safe_name(path)
    def test_roundtrip(self):
        exe=shutil.which('7zz') or shutil.which('7z')
        self.assertIsNotNone(exe)
        with tempfile.TemporaryDirectory() as d:
            root=Path(d);(root/'a.txt').write_bytes(b'abc');(root/'b.txt').write_bytes(b'def')
            subprocess.run([exe,'a','-t7z','input.7z','a.txt','b.txt'],cwd=root,check=True,stdout=subprocess.DEVNULL,timeout=30)
            src=root/'input.7z';out=root/'out.zip';self.assertEqual(m.convert(src,out),(2,6))
            with zipfile.ZipFile(out) as z:self.assertEqual(sorted(z.read(n) for n in z.namelist()),[b'abc',b'def'])
            with self.assertRaises(FileExistsError):m.convert(src,out)
            bad=root/'bad.7z';bad.write_bytes(src.read_bytes()[:20])
            with self.assertRaises(ValueError):m.convert(bad,root/'bad.zip')
            self.assertFalse((root/'bad.zip').exists())
if __name__=='__main__':unittest.main()
