"""End-to-end tests for the local editor. The recorder uses a synthetic device."""
import io
import json
import os
import random
import struct
import subprocess
import sys
import tempfile
import unittest
import wave
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
SAMPLE = ROOT / 'examples' / 'waiting-shed.json'


def audio_fixture():
    # 0.5 s of reproducible broadband noise for import, sync and mix tests.
    rng = random.Random(42)
    stream = io.BytesIO()
    with wave.open(stream, 'wb') as wav:
        wav.setparams((1, 2, 24000, 0, 'NONE', ''))
        wav.writeframes(b''.join(struct.pack('<h', rng.randint(-7000, 7000)) for _ in range(12000)))
    return dict(name="fixture.wav", mimeType="audio/wav", buffer=stream.getvalue())


def probe(file):
    return json.loads(subprocess.check_output([
        'ffprobe', '-v', 'error', '-show_streams', '-of', 'json', str(file)
    ]))['streams']


class Studio(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pw = sync_playwright().start()
        cls.browser = cls.pw.chromium.launch(
            executable_path=os.getenv("MASTERY_CHROMIUM"),
            args=['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream']
        )

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.pw.stop()

    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.folder = Path(self.temp.name)
        self.page = self.browser.new_page(viewport={'width': 360, 'height': 780})
        self.page.set_default_timeout(6000)
        self.errors = []
        self.page.on('pageerror', lambda e: self.errors.append(str(e)))
        self.page.on('dialog', lambda d: d.accept())
        self.page.goto((ROOT / "index.html").as_uri())

    def tearDown(self):
        self.page.close()
        self.temp.cleanup()
        self.assertEqual(self.errors, [])

    def download(self, element, name):
        with self.page.expect_download() as result:
            self.page.click(element)
        path = self.folder / name
        result.value.save_as(path)
        return path

    def test_samples_and_subtitles(self):
        self.assertEqual(self.page.evaluate('project()'), json.loads(SAMPLE.read_text(encoding='utf8')))
        saved = self.download('#srt', 'saved.srt')
        self.assertEqual(saved.read_bytes(), SAMPLE.with_suffix('.srt').read_bytes())
        self.page.fill('#text', '')
        later = self.download('#srt', 'later.srt').read_text()
        self.assertTrue(later.startswith('1\n00:00:03,000'))

    def test_layout(self):
        for width in [320, 360, 680, 764, 912, 1280]:
            self.page.set_viewport_size({'width': width, 'height': 780})
            for tab in ['shotTab', 'envTab', 'castTab', 'audioTab']:
                self.page.click('#'+tab)
                self.assertTrue(self.page.evaluate('document.documentElement.scrollWidth<=innerWidth'))

    def test_versions(self):
        p = self.page
        p.evaluate("""()=>{
          const legacy=[{ms:3456,note:'Hello',text:'Kumusta'}]
          const old={...project(),version:2}
          const data=[legacy,old,{...old,version:3},project()]
          for(const obj of data){
            const checked=parse(obj)
            if(!checked.scenes[0].weather||!checked.scenes[0].move)throw Error('Missing defaults')
          }
          if(parse(legacy).scenes[0].ms!==3456)throw Error('Changed timing')
        }""")
        for invalid in ['s.who=999','s.ms=-1','s.effect="bad"','s.other=s.who','s.voice={pcm:"!"}']:
            result = p.evaluate("""()=>{
                const doc=structuredClone(project()),s=doc.scenes[0];
                """ + invalid + """
                try{parse(doc);return false}catch{return true}
            }""")
            self.assertTrue(result)

    def test_motion_and_audio_clock(self):
        p = self.page
        p.click('#play')
        p.wait_for_function('t>200')
        p.click('#play')
        stopped = p.evaluate('t')
        p.wait_for_timeout(80)
        self.assertEqual(p.evaluate('t'), stopped)
        p.evaluate('seek(500)')
        first = p.inner_html('#actors')
        self.assertEqual(p.locator('#actors > g').count(), 2)
        p.evaluate('seek(1400)')
        self.assertNotEqual(first, p.inner_html('#actors'))
        p.evaluate('seek(500)')
        self.assertEqual(first, p.inner_html('#actors'))
        p.evaluate('seek(3000)')
        self.assertEqual(p.locator('#actors > g').count(), 1)
        self.assertEqual(p.inner_text('#caption'), 'Hinihintay kita.')

    def test_cast_and_settings(self):
        p = self.page
        p.click('#castTab')
        p.fill('#name','Ari')
        p.select_option('#style','Bob')
        p.click('#envTab')
        for k in range(6):
            p.locator('#locations button').nth(k).click()
            self.assertEqual(p.get_attribute('#placeArt','href'), '#scene'+str(k))
        p.select_option('#weather','Rain')
        p.select_option('#light','Night')
        p.click('#all')
        p.click('#shotTab')
        p.click('#copy')
        p.click('#next')
        p.click('#del')
        self.assertEqual(p.evaluate('scenes.length'),3)
        self.assertTrue(p.evaluate("scenes.every(s=>s.weather==='Rain')"))
        self.assertEqual(p.evaluate("cast[1].name"),"Ari")

    def test_import_round_trip(self):
        p = self.page
        p.click('#audioTab')
        p.set_input_files('#voiceFile',audio_fixture())
        p.wait_for_function('!!shot().voice')
        p.fill('#delay','0.25')
        p.click('#fit')
        self.assertEqual(p.evaluate('shot().ms'),750)
        self.assertEqual(p.evaluate('speechAt(shot(),100)'),0)
        self.assertGreater(p.evaluate('speechAt(shot(),400)'),0)
        p.set_input_files('#fxFile',audio_fixture())
        p.wait_for_function('!!shot().fx')
        saved = self.download('#save','voice.json')
        p.click('#blank')
        p.set_input_files('#file',saved)
        p.wait_for_function('!!shot().fx')
        self.assertEqual(p.evaluate('project()'),json.loads(saved.read_text(encoding='utf8')))
        self.assertEqual(p.evaluate('unpack(shot().voice).length'),12000)

    def test_synthetic_microphone(self):
        p = self.page
        p.click('#audioTab')
        p.click('#mic')
        p.wait_for_function("document.querySelector('#recTitle').textContent.includes('Recording ·')")
        p.wait_for_timeout(400)
        p.click('#finishRec')
        p.wait_for_function('!!shot().voice')
        self.assertGreater(p.evaluate('secondsOf(shot().voice)'),0.1)

    def test_desktop_export(self):
        project = json.loads(SAMPLE.read_text(encoding='utf8'))
        project['scenes'] = project['scenes'][:1]
        project['scenes'][0]['ms'] = 500
        source, dest = self.folder/'demo.json', self.folder/'demo.mp4'
        source.write_text(json.dumps(project))
        subprocess.run([sys.executable, str(ROOT/'tools/render.py'), str(source), str(dest),
                        '--width','540','--clean'],check=True)
        video, audio = probe(dest)
        self.assertEqual((video['codec_name'],video['nb_frames'],audio['codec_name']),('h264','15','aac'))

    def test_sound_effects(self):
        for effect in ['Weather','Knock','Phone','Steps','Silent']:
            result = self.page.evaluate("""effect=>{
              const s={...shot(),effect,fxDelay:0.1,ms:500};
              const a=soundFor(s,5), b=soundFor(s,5);
              return [a.length,a.slice(0,2400).every(v=>v===0),
                 a.every((v,k)=>v===b[k]),a.some(v=>v!==0)]
            }""",effect)
            self.assertEqual(result,[12000,True,True,effect!='Silent'])

    def test_export_cancellation(self):
        p = self.page
        if not p.evaluate("""async()=>!!window.VideoEncoder && (await VideoEncoder.isConfigSupported({
              width:540,height:960,codec:'avc1.420028',bitrate:2100000,framerate:30})).supported"""):
            self.skipTest("Browser lacks H.264 encoding")
        p.evaluate("seek(3200)")
        p.click('#movie')
        p.select_option('#resolution','540')
        p.click('#render')
        p.wait_for_function("document.querySelector('#meter').value>0")
        p.click('#dismiss')
        p.wait_for_function("document.querySelector('#render').disabled===false")
        self.assertEqual(p.evaluate('t'),3200)
        self.assertIn('canceled',p.inner_text('#result'))
        self.assertFalse(p.is_visible('#getVideo'))

    def test_browser_export(self):
        p = self.page
        if not p.evaluate("""async()=>!!window.VideoEncoder && (await VideoEncoder.isConfigSupported({
              width:540,height:960,codec:'avc1.420028',bitrate:2100000,framerate:30})).supported"""):
            self.skipTest("Browser lacks H.264 encoding")
        p.click('#blank')
        p.fill('#duration','1')
        p.fill('#text','Test')
        p.click('#audioTab')
        p.set_input_files('#voiceFile',audio_fixture())
        p.wait_for_function('!!shot().voice')
        p.click('#movie')
        p.select_option('#resolution','540')
        p.click('#render')
        p.wait_for_selector('#getVideo:visible',timeout=30000)
        movie = self.download('#getVideo','test.mp4')
        video,audio = probe(movie)
        self.assertEqual((video['width'],video['height'],video['nb_frames']),(540,960,'30'))
        self.assertIn(audio['codec_name'],['aac','opus'])
        pcm = subprocess.check_output(['ffmpeg','-v','error','-i',str(movie),'-vn','-f','s16le','pipe:1'])
        self.assertTrue(any(pcm[:20000]))


if __name__ == '__main__':
    unittest.main()
