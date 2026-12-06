import * as art from './animations.js';
import {castPicker} from '../cast-picker.js';
export const createCharacterPicker=(onChange,hero)=>castPicker(art,'Shrek',onChange,hero);
