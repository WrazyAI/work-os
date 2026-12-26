#!/usr/bin/env node
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {dirname} from 'node:path';
import {scoreShort,trackFor} from './score.mjs';
const rig=dirname(fileURLToPath(import.meta.url));
// Fail before expensive capture if a film has no music.
for(const slug of process.argv.slice(2))trackFor(slug);
for(const slug of process.argv.slice(2)){
  console.log(`Capturing ${slug}`);
  execFileSync(process.execPath,[rig+'/shoot.mjs',slug],{stdio:'inherit'});
  const dir=(process.env.FILM_OUT||'/tmp/work-os-render/recuts/output')+'/'+slug;
  const evidence=JSON.parse(readFileSync(dir+'/evidence.json','utf8'));
  scoreShort(slug,dir+'/silent.mp4',dir+'/'+slug+'.mp4');
  execFileSync('ffmpeg',['-y','-v','error','-i',dir+'/poster.png','-frames:v','1','-q:v','3',dir+'/'+slug+'.jpg']);
  execFileSync('ffmpeg',['-y','-v','error','-i',dir+'/'+slug+'.mp4','-vf','fps=1/5,scale=640:-1,tile=2x6','-frames:v','1',dir+'/contact.jpg']);
  console.log(`Finished ${slug}: ${evidence.duration.toFixed(2)}s; ${evidence.actions.length} actions.`);
}
