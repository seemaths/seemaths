import {characters} from './fighters.js';
import {createCastArt} from '../cast-art.js';
export {characters};
export let selectedCharacter;
const art=createCastArt(characters,new URL('./',import.meta.url),'quode-arcade-shrek-character',id=>{selectedCharacter=id;});
export const {availableCharacters,library,slots,stagePoses,banners,selectCharacter,questionPose,frozenPose,
  nextHomeBanner,bannerPoster,preloadCelebrations,animationImage,clearFighterAnimation,fighterCelebration}=art;
