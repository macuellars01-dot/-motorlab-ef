"""Material families, dimensions in metres, and interaction sockets. Geometry is schematic."""
from dataclasses import dataclass
@dataclass(frozen=True)
class Item:
 label:str
 geometry:str
 size:tuple
 sockets:tuple
 physics:str
# Static dimensions are editable; these are teaching-scale presets, not official specifications.
ITEMS={
 'football':Item('Balón de fútbol','sphere',(.105,),('foot','hand'),'roll'),
 'basketball':Item('Balón de baloncesto','sphere',(.12,),('hand','floor'),'bounce'),
 'volleyball':Item('Balón de voleibol','sphere',(.105,),('hand','forearm'),'flight'),
 'handball':Item('Balón de balonmano','sphere',(.085,),('hand',),'flight'),
 'tennis_ball':Item('Pelota de tenis','sphere',(.033,),('racket','hand'),'bounce'),
 'foam_ball':Item('Pelota de espuma','sphere',(.09,),('hand','foot'),'flight'),
 'giant_ball':Item('Balón gigante','sphere',(.48,),('hands','body'),'bounce'),
 'medicine_ball':Item('Balón medicinal','sphere',(.15,),('hands',),'heavy'),
 'cone':Item('Cono','cone',(.13,.35),('base','top'),'static'),
 'chino':Item('Cono chino','disc_cone',(.13,.06),('base','top'),'static'),
 'hoop':Item('Aro','torus',(.30,.015),('rim','center'),'rigid'),
 'rope':Item('Cuerda','curve',(2.4,.015),('end_A','end_B'),'flexible_pending'),
 'skipping_rope':Item('Comba','curve',(2.4,.012),('handle_A','handle_B'),'flexible_pending'),
 'stick':Item('Pica','cylinder',(.018,1.15),('shaft','end_A','end_B'),'rigid'),
 'baton':Item('Testigo','cylinder',(.021,.30),('grip',),'rigid'),
 'bench':Item('Banco sueco','bench',(1.6,.32,.4),('top','ends'),'static'),
 'mat':Item('Colchoneta','box',(1.8,.85,.07),('surface',),'static'),
 'goal':Item('Portería','goal',(2.,1.3,1.),('mouth','posts'),'static'),
 'hurdle':Item('Valla de iniciación','goal',(1.,.55,.10),('bar','base'),'static'),
 'marker':Item('Marcador de suelo','disc',(.19,),('center',),'static'),
 'beanbag':Item('Saquito','box',(.18,.12,.045),('grip',),'rigid'),
 'frisbee':Item('Disco volador','disc',(.13,),('rim','center'),'flight'),
 'skittle':Item('Bolo','cylinder',(.035,.25),('base','top'),'rigid'),
 'box':Item('Caja','box',(.45,.35,.3),('edges','inside'),'static'),
 'step':Item('Step','box',(.8,.3,.15),('surface',),'static'),
 'plinth':Item('Plinto','box',(.7,.5,.75),('surface',),'static'),
 'balloon':Item('Globo','sphere',(.13,),('surface',),'flight'),
 'tape':Item('Cinta / línea','curve',(2.,.012),('ends',),'static'),
 'chalk':Item('Tiza','cylinder',(.009,.10),('grip',),'rigid'),
 'balance_beam':Item('Barra de equilibrio','box',(2.,.12,.15),('top',),'static'),
 'pool_noodle':Item('Churro piscina','curve',(1.45,.035),('ends','shaft'),'flexible_pending'),
 'kickboard':Item('Tabla de natación','box',(.4,.25,.04),('edges',),'buoyancy_pending'),
 'float':Item('Flotador','torus',(.25,.07),('rim',),'buoyancy_pending'),
 'cards':Item('Tarjetas','box',(.12,.08,.008),('edges',),'rigid'),
 'dice':Item('Dado','box',(.10,.10,.10),('faces',),'rigid'),
 'wall':Item('Pared','box',(3.,.15,2.),('surface',),'static'),
 'racket':Item('Raqueta','racket',(.12,.55),('grip','face'),'rigid'),
 'paddle':Item('Pala','racket',(.13,.32),('grip','face'),'rigid'),
}
PENDING=['red','canasta con tablero','pañuelo flexible','peto textil','paracaídas','cinta elástica','hockey stick','volante de bádminton','trampolín','espaldera','bici','patín','mesa de ping-pong','silla','pelota de rugby','pelota con cordón','pértiga','cesta','cubo','zancos','bolas malabares','tabla con ruedas','aparatos de gimnasia','material adaptado']
