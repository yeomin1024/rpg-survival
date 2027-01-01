// VERSION: v12.0.0 — 2027-01-01 — 바다 3D판 페이지(claude.ai) 폴더 만들기. 사용: node tools/page.mjs <만들 폴더>
import { cpSync, mkdirSync, readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs';
const out = process.argv[2], pub = new URL('../public/', import.meta.url).pathname; if (!out || existsSync(out)) { console.error('아직 없는 폴더 이름을 주세요'); process.exit(1); }
mkdirSync(out, { recursive: true }); for (const d of ['fonts', 'js', 'shared', 'vendor', 'sea', 'style.css']) cpSync(pub + d, `${out}/${d}`, { recursive: true });
for (const f of ['index.html', 'view2d.js', 'art.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png']) rmSync(`${out}/sea/${f}`, { force: true });
const META = '<meta name="claude:search" content="배를 조립해 싸우는 3D 해전 로그라이크 서바이벌 웹 게임. 정비에서 함포, 장비, 벽을 놓아 배를 키우고 보물섬을 털어 바다 괴물과 적선 열아홉 척을 상대로 끝없이 살아남는다. 설정에서 상대 수와 움직임을 정하고 무기와 아이템을 얻어 시험할 수 있다. 복셀 그래픽, 혼자 하기, 키보드·마우스·터치 지원.">';
let s = readFileSync(`${pub}sea/index.html`, 'utf8'); const R = (a, b) => { const n = s.replace(a, b); if (n === s) throw new Error(`index.html 이 달라졌습니다: ${a}`); s = n; };
R('../style.css', 'style.css'); R('href="sea.css"', 'href="sea/sea.css"'); R('src="boot.js"', 'src="sea/boot.js"'); R(/<!-- 홈 화면 앱.*\n.*\n/, ''); R('</title>\n', `</title>\n${META}\n`); R(/\s*<a id="alt".*?<\/a>/, ''); s = s.replace(/\s*<a [^>]*href="\.\.\/[^"]*".*?<\/a>/g, '');
if (s.includes('../')) throw new Error('상위 폴더 경로가 남아 있습니다'); writeFileSync(`${out}/index.html`, s); console.log('만듦', out);
