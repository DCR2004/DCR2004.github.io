# Cria regadr/RegaDR_ficha_tecnica.pdf e regadr/imagens/partilha.jpg. Uso: python3 ferramentas/gerar_ficha.py
import json, pathlib, subprocess, html, io
from playwright.sync_api import sync_playwright
R = pathlib.Path(__file__).resolve().parent.parent / 'regadr'
G = json.loads(subprocess.check_output(['node', '-e', f"require('{R}/funcoes.js');console.log(JSON.stringify(REGADR_FUNCOES))"]))
n = sum(len(g['f']) for g in G); a = sum(1 for g in G for x in g['f'] if x.get('auto'))
grupos = ''.join(f"<section><h3>{html.escape(g['nome'])}</h3><p>{html.escape('; '.join(x['nome'] for x in g['f']))}.</p></section>" for g in G)
gota = '<svg viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#0a7896"/><path d="M16 5.5c4 5.200 7.400 9.200 7.400 13.400a7.400 7.400 0 0 1-14.800 0c0-4.200 3.400-8.200 7.400-13.400z" fill="#fff"/></svg>'
base = (R / 'base.css').read_text().replace('url(fontes/', f'url(file://{R}/fontes/')
dados = [('Ecrã', 'Tátil de 10,1 polegadas, 1920 × 1200, na porta do quadro'), ('Computador', 'Raspberry Pi 5, dentro do quadro'), ('Comunicação', 'RS485, protocolo Modbus RTU'), ('Internet', 'Não precisa. Só para a ligação ao AgroDR'),
  ('Setores de rega', 'Até 50'), ('Bombas, válvulas mestre, filtros, depósitos, sensores e autómatos', 'Até 50 de cada tipo'), ('Programas', 'Até 100'), ('Rega', 'Por tempo, em sequência, em simultâneo ou por pulsos'),
  ('Sensores', 'Pressão, caudal, consumo elétrico da bomba, pH, condutividade e nível'), ('Histórico', '366 dias por setor e os 1000 acontecimentos mais recentes'), ('Acesso', 'Consulta livre, senha de operador e senha de administrador'), ('Outros ecrãs', 'Telemóvel, tablet ou computador na rede local, um a comandar de cada vez')]
ficha = f'''<!DOCTYPE html><html lang="pt-PT"><head><meta charset="utf-8"><title>RegaDR, ficha técnica</title><style>{base}
@page{{size:A4;margin:16mm 17mm}}body{{background:#fff;font-size:10.5pt;line-height:1.45}}
header{{display:flex;align-items:center;gap:10px;font:700 17pt/1 var(--tit)}}header svg{{width:30px}}header span{{margin-left:auto;font:400 10.5pt var(--txt);color:var(--tinta-2)}}
h1{{font:700 25pt/1.15 var(--tit);margin:22px 0 8px}}h2{{font:700 15pt/1.2 var(--tit);margin:14px 0 6px}}h3{{font:700 11pt/1.3 var(--tit)}}
img{{display:block;width:78%;border-radius:8px;margin:12px 0 4px}}table{{width:100%;border-collapse:collapse}}td{{border-top:1px solid #c4d3d1;padding:4px 0;vertical-align:top}}td:first-child{{width:38%;color:var(--tinta-2);padding-right:14px}}
.g{{columns:2;column-gap:26px}}.g section{{break-inside:avoid;padding:7px 0;border-top:1px solid #c4d3d1}}.g p{{font-size:10pt;color:var(--tinta-2)}}.p2{{break-before:page}}footer{{margin-top:16px;font-size:10pt;color:var(--tinta-2);border-top:1px solid #c4d3d1;padding-top:8px}}</style></head><body>
<header>{gota}RegaDR<span>Ficha técnica</span></header>
<h1>Controlo de rega e fertirrega num só ecrã</h1><p>Rega à hora marcada, doseia a fertirrega e vigia a água do furo até ao último setor. Quando algo falha, para o que tem de parar e diz a causa provável.</p>
<img src="file://{R}/imagens/painel.webp"><p style="font-size:10pt;color:var(--tinta-2)">Painel geral, com dados simulados.</p>
<h2>Características</h2><table>{''.join(f'<tr><td>{k}</td><td>{v}</td></tr>' for k, v in dados)}</table>
<div class="p2"><h2 style="margin-top:0">{n} funções, {a} delas automáticas</h2><div class="g">{grupos}</div></div>
<footer>Experimente o sistema completo num ambiente simulado: <a href="https://dcr2004.github.io/regadr/simulador/">dcr2004.github.io/regadr/simulador</a>. Características sujeitas a alteração.</footer></body></html>'''
partilha = f'''<!DOCTYPE html><html><head><meta charset="utf-8"><style>{base}
body{{width:1200px;height:630px;overflow:hidden;position:relative;padding:64px 0 0 68px}}header{{display:flex;gap:16px;align-items:center;font:700 40px var(--tit)}}header svg{{width:54px}}
h1{{font:700 58px/1.1 var(--tit);font-stretch:108%;letter-spacing:-.02em;width:470px;margin-top:62px}}p{{font-size:27px;color:var(--tinta-2);margin-top:26px;width:440px;line-height:1.4}}
.m{{position:absolute;left:600px;top:92px;width:860px;background:#16282d;padding:14px;border-radius:18px}}img{{width:100%;display:block;border-radius:6px}}</style></head><body><header>{gota}RegaDR</header><h1>A rega, as bombas e os adubos num só ecrã</h1><p>Experimente no simulador</p><div class="m"><img src="file://{R}/imagens/painel.webp"></div></body></html>'''
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--allow-file-access-from-files'])
    t = pathlib.Path('/tmp/ficha.html'); t.write_text(ficha); g = b.new_page(); g.goto(f'file://{t}'); g.wait_for_timeout(800)
    g.pdf(path=str(R / 'RegaDR_ficha_tecnica.pdf'), prefer_css_page_size=True, print_background=True, tagged=True)
    t.write_text(partilha); g = b.new_page(viewport={'width': 1200, 'height': 630}); g.goto(f'file://{t}'); g.wait_for_timeout(800)
    g.screenshot(path=str(R / 'imagens/partilha.jpg'), type='jpeg', quality=86); b.close()
