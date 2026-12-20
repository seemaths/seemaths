import {writeFile} from 'node:fs/promises';
import path from 'node:path';
import {illustratedSkins,giphySkin} from '../public/assignment-arcade/skins.js';
import {onlineTheme} from '../public/assignment-arcade/skins/giphy/config.js';

// Generate the chat catalogue from the same skin names and icons as the creator.
// No GIF media, response payload or media URL is bundled.
export async function buildArcadeChatCatalog(output) {
  const skins = {
    'street-fighter':{title:'Street Fighter',image:'/arcade-player/assets/poses/stance.png'},
    shrek:{title:'Shrek',image:'/assignment-arcade/skins/shrek/assets/poses/shrek-portrait.png'},
    ...Object.fromEntries(Object.entries(illustratedSkins).map(([skin,title])=>[skin,{title,image:`/assignment-arcade/skins/${skin}/icon.webp`}])),
    [giphySkin]:{title:onlineTheme.title,giphy:{query:onlineTheme.previewQuery,webKey:onlineTheme.webKey,desktopKey:onlineTheme.desktopKey}},
  };
  await writeFile(path.join(output,'assignment-arcade/chat-skins.json'),JSON.stringify({skins},null,2)+'\n');
}
