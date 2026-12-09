import test from 'node:test';import assert from 'node:assert/strict';import {validatePack,countWords} from './exam-library.js';
const item={book:20,test:4,skill:'reading',text:'A text.'};
test('import validated units and retain attachment',()=>{const file=new Blob(['audio']);assert.equal(validatePack({items:[{...item,audio:'a.mp3'}]},new Map([['a.mp3',file]]))[0].audio,file);});
test('reject malformed, duplicate, or incomplete packs',()=>{for(const items of [[item,item],[{...item,book:21}],[{...item,pdf:'missing.pdf'}],[{...item,skill:'invalid'}],[]])assert.throws(()=>validatePack({items}));});
test('English word count',()=>assert.equal(countWords("It's a well-known place."),4));
