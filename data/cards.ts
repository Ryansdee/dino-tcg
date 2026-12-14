export const species = ['Carnotaurus','Omniraptor','Deinosuchus','Stegosaurus','Ceratosaurus','Troodon','Dilophosaurus','Herrerasaurus','Pteranodon','Dryosaurus','Tenontosaurus','Hypsilophodon','Pachycephalosaurus','Maiasaura','Diabloceratops','Triceratops','Beipiaosaurus','Gallimimus','Kentrosaurus','Austroraptor','Allosaurus','Tyrannosaurus','Ankylosaurus']
const links=['gthvbi7qdpconyt','lvyjnldavz9brcc','x6swi3peqn31sg2','awvhaxnfk5xmx9z','ipw9tbnoqwssqzo','19te4sgs1p2fbgu','18aoqlf0tbuqpzo','ul3bjwefuyio1ux','ucmgg7mdysudan0','3ihnbcvdtjigbgt','s2st294wtnwclwn','x73l153l54v6mjl']
const prefixes: Record<string,string> = {
  Herrerasaurus: 'herrerra',
  Ankylosaurus: 'anky'
}
export const rarities = [
  {name:'Commune', slug:'common', color:'#a9b5b2', chance:65},
  {name:'Peu commune', slug:'uncommon', color:'#84cc78', chance:22},
  {name:'Rare', slug:'rare', color:'#74b8ff', chance:8},
  {name:'Épique', slug:'epic', color:'#bb8bff', chance:3.5},
  {name:'Légendaire', slug:'legend', color:'#f9d675', chance:1.5}
]
export const cards = species.flatMap((name,i) => rarities.map((r,j) => ({
  id: String(i*rarities.length+j+1).padStart(3,'0'),
  name, rarity:r.name, color:r.color, level:j, chance:r.chance,
  available: Boolean(prefixes[name] || links[i]),
  image: prefixes[name] ? `/cards/${prefixes[name]}-${r.slug}.png` : null,
  canva: links[i] ? `https://canva.link/${links[i]}` : null
})))
export type Card = typeof cards[number]
