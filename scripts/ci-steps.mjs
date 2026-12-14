#!/usr/bin/env node
/**
 * The one list of CI steps, and the runner that executes it.
 *
 * `.github/workflows/ci.yml` calls `npm run check`, and `npm run check` runs
 * this list in order. The workflow and the local command therefore cannot
 * drift: there is only one list.
 *
 * The list starts after the environment steps, which are setup and not checks:
 * the checkout, the Node install and `npm ci`. CI runs those before
 * `npm run check`; running `npm ci` inside the list would delete the installed
 * modules halfway through the run.
 *
 * The checks cover the sections the site publishes: climbing (crags, via
 * ferrata and alpine objectives), caving (show caves and guided caves), mountain
 * biking trails and water (surf breaks). The summit, activity and trail
 * pipelines left main.
 *
 * The runner stops at the first failing step and exits non-zero.
 *
 * Usage:
 *   npm run check                 # run every step, stop on the first failure
 *   npm run check -- --list       # print the list and run nothing
 *   npm run check -- --from 5     # start at step 5 (a one-based index)
 */
import { spawnSync } from "node:child_process";
import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

/** One entry per step in .github/workflows/ci.yml, in workflow order. */
export const CI_STEPS = [
  {
    name: "Check data freshness",
    run: "npm run check:data-fresh",
  },
  {
    name: "Validate the climbing catalogue",
    run: "npm run validate:climbing",
  },
  {
    name: "Validate the via ferrata catalogue",
    run: "npm run validate:ferrata",
  },
  {
    name: "Validate the alpine catalogue",
    run: "npm run validate:alpine",
  },
  {
    name: "Validate the caving catalogue",
    run: "npm run validate:caving",
  },
  {
    name: "Validate the mountain biking catalogue",
    run: "npm run validate:biking",
  },
  {
    name: "Validate the surfing catalogue",
    run: "npm run validate:surfing",
  },
  {
    name: "Check the climbing spot counts",
    run: "node scripts/climbing/check-spot-counts.mjs",
  },
  {
    name: "Type-check the app",
    run: "npm run typecheck",
  },
  {
    name: "Run the test suite",
    run: "npm test",
  },
  {
    name: "Build the app",
    run: "npm run build",
  },
  {
    name: "Build the Worker bundle",
    run: "npm run build:worker",
  },
  {
    name: "Confirm the build produced its public files",
    run: `node -e "const fs=require('node:fs');const files=['dist/index.html','dist/sitemap.xml','dist/sitemap-places.xml','dist/sitemap-sections.xml','dist/sitemap-guides.xml','dist/sitemap-pages.xml','dist/robots.txt','dist-worker/index.js'];const missing=files.filter((file)=>!fs.existsSync(file)||fs.statSync(file).size===0);if(missing.length){console.error('Missing build output: '+missing.join(', '));process.exit(1);}console.log('Build output present: '+files.join(', '));"`,
  },
  {
    name: "Confirm the sitemap index, its children and the real host",
    run: `node -e "const fs=require('node:fs');const children=['sitemap-places.xml','sitemap-sections.xml','sitemap-guides.xml','sitemap-pages.xml'];const index=fs.readFileSync('dist/sitemap.xml','utf8');const missingChildren=children.filter((name)=>!index.includes(name));if(missingChildren.length){console.error('The sitemap index is missing '+missingChildren.join(', '));process.exit(1);}const xml=[index,...children.map((name)=>fs.readFileSync('dist/'+name,'utf8'))].join(' ');const retired=['/caves/','/activities/','/trails/','/peaks/','/summits','/areas/','/catalogue'].filter((part)=>xml.includes(part));if(retired.length){console.error('Retired section in the sitemap: '+retired.join(', '));process.exit(1);}const missing=['/climbing','/places','/ferrata/','/alpine/','/cycling/','/water','/surfing/'].filter((part)=>!xml.includes(part));if(missing.length){console.error('The sitemap is missing '+missing.join(', '));process.exit(1);}const wrongHost=['localhost','127.0.0.1','example.com'].filter((part)=>xml.includes(part));if(wrongHost.length){console.error('The sitemap uses a placeholder host: '+wrongHost.join(', '));process.exit(1);}if(!xml.includes('https://terrane-r2d2.vercel.app/')){console.error('The sitemap does not use the public host.');process.exit(1);}console.log('Sitemap scope: an index of four child sitemaps on the public host, with cycling and surfing.');"`,
  },
  {
    name: "Confirm the prerendered fixed pages",
    run: "node scripts/check-prerendered.mjs",
  },
];

export function runSteps(steps) {
  for (let index = 0; index < steps.length; index += 1) {
    const step = steps[index];
    console.log(`\n=== [${index + 1}/${steps.length}] ${step.name} ===`);
    console.log(`$ ${step.run}`);
    const result = spawnSync(step.run, {
      shell: true,
      stdio: "inherit",
      cwd: process.cwd(),
      env: process.env,
    });
    if (result.error) {
      console.error(`\nCheck failed to start at step ${index + 1} (${step.name}): ${result.error.message}`);
      return 1;
    }
    if (result.status !== 0) {
      console.error(`\nCheck failed at step ${index + 1} of ${steps.length}: ${step.name}`);
      return result.status ?? 1;
    }
  }
  console.log(`\nAll ${steps.length} checks passed.`);
  return 0;
}

const isMain =
  process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isMain) {
  const args = process.argv.slice(2);
  if (args.includes("--list")) {
    for (const [index, step] of CI_STEPS.entries()) {
      console.log(`${index + 1}. ${step.name}: ${step.run}`);
    }
    process.exit(0);
  }
  const from = args.indexOf("--from");
  let steps = CI_STEPS;
  if (from !== -1) {
    const start = Number(args[from + 1]);
    if (!Number.isInteger(start) || start < 1 || start > CI_STEPS.length) {
      console.error(`--from needs a step number between 1 and ${CI_STEPS.length}`);
      process.exit(2);
    }
    steps = CI_STEPS.slice(start - 1);
  }
  process.exit(runSteps(steps));
}
