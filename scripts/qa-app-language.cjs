/* Isolated real RN-web Settings/quiz checks. Never opens learner data or a device. */
/* global __dirname */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { build } = require('esbuild');
const { chromium } = require('C:/Users/Admin/.vscode/extensions/vscjava.migrate-java-to-azure-1.24.0-win32-x64/node_modules/playwright');

(async () => {
  const output = path.resolve('../outputs/ui-language-2026-11-17');
  const stubs = {
    'expo-router': `import {useEffect} from 'react';export const router={push(p){window.qa.navigation=p},replace(){},back(){},canGoBack(){return true}};export const useIsFocused=()=>true;export const useFocusEffect=cb=>useEffect(cb,[cb]);`,
    'expo-router/react-navigation': `import {createContext} from 'react';export const HeaderShownContext=createContext(true);`,
    'expo-sqlite': `export const useSQLiteContext=()=>null;`,
    'expo-secure-store': `export const getItemAsync=async()=>null,setItemAsync=async()=>{};`,
    'react-native-safe-area-context': `import {View} from 'react-native';export const SafeAreaView=({edges,...props})=><View {...props}/>;export const useSafeAreaInsets=()=>({top:0,bottom:0,left:0,right:0});`,
    '@expo/vector-icons': `import {Text} from 'react-native';export const Ionicons=({name,color,size})=><Text aria-hidden style={{color,fontSize:size}}>{name.includes('check')?'✓':name.includes('language')?'文':'○'}</Text>;`,
    '@/components/ChineseAIEntry': `export const ChineseAIEntry=()=>null;`,
    '@/components/community/SocialUI': `import {Text,View} from 'react-native';export const AccountIdentityCard=()=> <View style={{padding:18}}><Text>Người học · tung@example.test</Text></View>;`,
    '@/components/AudioButton': `export const AudioButton=()=>null;`,
    '@/components/learning/PracticeArt': `export const PracticeArt=()=>null;`,
    '@/hooks/use-path-access': `export const usePathAccess=()=>({allOpen:false,ready:true,saving:false,error:null,load(){},change(){throw Error('Path preference must not change')}});`,
    '@/db/repository': `export const getSettings=async()=>window.qa.initialSettings;export async function saveSettings(){window.qa.learningWrites++;throw Error('Learning data must not be written');}export const saveReviewSchedule=saveSettings;`,
    '@/db/backup-repository': `export async function exportLocalBackup(){throw Error('No database in fixture')};export const importLocalBackup=exportLocalBackup;`,
    '@/services/backup/device-archive': `export const hasArchiveRestorePoint=()=>false;export const createDeviceBackupArchive=async()=>null,materializeArchiveImages=async()=>null,pickBackup=async()=>null,readRestorePointArchive=async()=>null,shareBackupArchive=async()=>null,writeBackupArchiveFile=()=>null,writeRestorePointArchive=async()=>null,validateLegacyImageUris=()=>{};`,
    '@/services/backup/file': `export const hasRestorePoint=()=>false,readRestorePointText=async()=>null;`,
    '@/services/notifications/daily-study-reminder': `export const getDailyStudyReminderPermission=async()=> 'denied',syncDailyStudyReminder=async()=>({status:'disabled'});`,
    '@/services/analytics/analytics-service': `export const AnalyticsEvent={},track=()=>{};`,
    '@/services/feedback/feedback-service': `export async function playHaptic(){};export async function playFeedback(){}`,
  };
  const fixtureSettings = {
    dailyNewWordGoal:10,learnSessionSize:10,dailyStudyMinutes:30,dailyReviewGoal:100,desiredRetention:0.9,selectedHskBands:[1],simplifiedOrTraditional:'simplified',pinyinVisibility:true,toneColorEnabled:true,soundEnabled:true,autoPlayAudio:false,speechRate:0.82,hapticEnabled:false,themeMode:'light',motionMode:'off',dailyReminderEnabled:false,dailyReminderHour:19,dailyReminderMinute:0,onboardingCompleted:true,reviewStyle:'automatic',reviewSessionSize:10,practiceWritingEarly:false,
  };
  const bundle = await build({
    stdin:{resolveDir:path.resolve(__dirname,'..'),loader:'tsx',contents:`
      import {useState} from 'react';import {createRoot} from 'react-dom/client';import {View,TextInput} from 'react-native';
      import Profile from './src/app/(tabs)/profile';import {AppLanguageSettings} from './src/components/AppLanguageSettings';
      import {CommunityLearningQuiz} from './src/components/community/LearningQuiz';import {LocaleHydrator} from './src/services/i18n/LocaleHydrator';
      import {appLocaleStore} from './src/services/i18n/use-translate';import {LanguageProvider} from './src/services/languages/LanguageProvider';import {LanguageController,defaultLanguagePreferences} from './src/services/languages/controller';
      import {ThemeProvider} from './src/theme/ThemeProvider';import {SystemReducedMotionProvider} from './src/hooks/use-reduced-motion';import {useAppStore} from './src/stores/app-store';
      window.qa={learningWrites:0,initialSettings:${JSON.stringify(fixtureSettings)}};
      useAppStore.getState().setSettings(window.qa.initialSettings);
      const controller=new LanguageController({read:async()=>defaultLanguagePreferences,write:async()=>{window.qa.learningWrites++}},defaultLanguagePreferences);
      controller.protect('SESSION');
      window.qa.state=()=>({locale:appLocaleStore.getState().locale,learning:controller.sessionContext('qa-active'),settings:useAppStore.getState().settings,writes:window.qa.learningWrites});
      window.qa.theme=value=>useAppStore.getState().setSettings({...useAppStore.getState().settings,themeMode:value});
      const quiz={kind:'meaning',question:'汉字 → nghĩa',chinese:'学习',choices:['Bài học','Ngữ pháp'],answer:0,explanation:'Nội dung học do người dùng nhập'};
      function App(){const [session,setSession]=useState(false);window.qa.session=()=>setSession(true);return <SystemReducedMotionProvider><ThemeProvider><LanguageProvider controller={controller}><LocaleHydrator/><View style={{height:'100vh'}}>{session?<View style={{flex:1,padding:20,gap:20}}><AppLanguageSettings/><TextInput testID="student-draft" defaultValue="Tên bộ từ của tôi · 你好"/><CommunityLearningQuiz quiz={quiz}/></View>:<Profile/>}</View></LanguageProvider></ThemeProvider></SystemReducedMotionProvider>}
      createRoot(document.getElementById('root')).render(<App/>);
    `},bundle:true,write:false,format:'iife',jsx:'automatic',resolveExtensions:['.web.tsx','.web.ts','.web.js','.tsx','.ts','.js','.json'],
    alias:{'react-native':'react-native-web','react-native-svg':path.resolve(__dirname,'../node_modules/react-native-svg/lib/module/ReactNativeSVG.web.js')},
    define:{'process.env.NODE_ENV':'"production"','process.env':'{}',__DEV__:'false',global:'globalThis'},
    plugins:[{name:'isolated',setup(b){b.onResolve({filter:/.*/},args=>Object.hasOwn(stubs,args.path)?{path:args.path,namespace:'stub'}:undefined);b.onLoad({filter:/.*/,namespace:'stub'},args=>({contents:stubs[args.path],loader:'tsx',resolveDir:path.resolve(__dirname,'..')}));}}],
  });
  const server=http.createServer((req,res)=>{res.setHeader('Content-Type',req.url==='/bundle.js'?'application/javascript':'text/html; charset=utf-8');res.end(req.url==='/bundle.js'?bundle.outputFiles[0].contents:'<meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body,#root{margin:0;height:100%}</style><div id="root"></div><script src="/bundle.js"></script>');});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  let browser;const errors=[],checks=[];
  try{
    browser=await chromium.launch({headless:true,executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'});
    const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
    page.on('pageerror',e=>errors.push(e.stack));page.setDefaultTimeout(12000);
    const choose=async name=>page.getByRole('radio',{name,exact:true}).click();
    const overflow=async()=>assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,'no horizontal overflow');
    const heading=async name=>page.getByRole('heading',{name,exact:true}).waitFor();
    await page.goto(`http://127.0.0.1:${server.address().port}`);await heading('Ngôn ngữ ứng dụng');
    const baseline=await page.evaluate(()=>window.qa.state());
    for(const [locale,name,title]of [['vi','Tiếng Việt','Ngôn ngữ ứng dụng'],['en','English','App language'],['zh','中文（简体）','应用语言']]){
      await choose(name);await heading(title);await overflow();
      assert.equal(await page.getByRole('radio',{name,exact:true}).getAttribute('aria-checked'),'true');
      await page.getByRole('heading',{name:title,exact:true}).scrollIntoViewIfNeeded();
      await page.screenshot({path:path.join(output,`settings-${locale}-390.png`)});
      const state=await page.evaluate(()=>window.qa.state());assert.equal(state.locale,locale);assert.deepEqual(state.learning,baseline.learning);assert.deepEqual(state.settings,baseline.settings);assert.equal(state.writes,0);
    }
    checks.push('three languages update immediately in actual Settings without learning writes');
    await page.reload();await heading('应用语言');assert.equal(await page.evaluate(()=>document.documentElement.lang),'zh-CN');checks.push('reload persistence and document language');
    for(const width of [320,1280]){await page.setViewportSize({width,height:900});await overflow();await page.getByRole('heading',{name:'应用语言',exact:true}).scrollIntoViewIfNeeded();await page.screenshot({path:path.join(output,`settings-zh-${width}.png`)});}
    await page.evaluate(()=>window.qa.theme('dark'));await page.setViewportSize({width:390,height:844});await page.screenshot({path:path.join(output,'settings-zh-dark.png')});await page.evaluate(()=>window.qa.theme('light'));
    checks.push('320px, 390px, desktop 1280px and dark theme');
    await choose('English');await heading('App language');
    await page.evaluate(()=>{window.qa.originalSet=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='4chinese.interface-language.v1')throw Error('storage unavailable');return window.qa.originalSet.call(this,k,v)};});
    await choose('中文（简体）');await page.getByText('Could not save. Your previous language is still selected. Please try again.',{exact:true}).waitFor();assert.equal((await page.evaluate(()=>window.qa.state())).locale,'en');
    await page.evaluate(()=>{Storage.prototype.setItem=window.qa.originalSet});await choose('中文（简体）');await heading('应用语言');checks.push('failed persistence retains current language; retry succeeds');
    await page.evaluate(()=>window.qa.session());await page.getByTestId('student-draft').fill('Tên bộ từ của tôi · 你好 · keep this');
    await page.getByRole('button',{name:'Bài học',exact:true}).click();
    await choose('English');await heading('App language');await page.getByText('Correct!',{exact:true}).waitFor();
    await page.getByText('汉字 → nghĩa',{exact:true}).waitFor();await page.getByText('Nội dung học do người dùng nhập',{exact:true}).waitFor();
    assert.equal(await page.getByTestId('student-draft').inputValue(),'Tên bộ từ của tôi · 你好 · keep this');
    assert.equal(await page.getByRole('button',{name:'Bài học',exact:true}).count(),1);
    await page.getByRole('radio',{name:'Tiếng Việt',exact:true}).focus();await page.keyboard.press('Enter');await heading('Ngôn ngữ ứng dụng');
    await page.getByRole('radio',{name:'English',exact:true}).evaluate(el=>{el.click();el.click()});await heading('App language');
    assert.equal((await page.evaluate(()=>window.qa.state())).writes,0);checks.push('real quiz selection and user draft survive language switch; raw learning content unchanged; keyboard and rapid taps');
    assert.deepEqual(errors,[]);checks.push('no browser errors');
    fs.writeFileSync(path.join(output,'browser-results.json'),JSON.stringify({checks,errors,verification:'RN-web fixture, real Settings and quiz; no learner database/device'},null,2));
    console.log(JSON.stringify({passed:checks.length,checks},null,2));
  }finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});
