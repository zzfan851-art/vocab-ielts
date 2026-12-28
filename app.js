import {mergeStudio,legacyStudio} from './studio-sync.js';
import { trackVisits, sendActivity } from "./app-visits.js";
import { setupPushSettings } from "./notification-settings.js";
import {setupExams, setupArchive, renderExam, renderArchive, leaveExam, refreshExamArchive} from "./exam-view.js";
import {renderMock, stopMock, openMockSubject} from "./mock-view.js";
import {setupPartners, refreshPartners, renderPartners, refreshPresenceMode, openPartnerInbox} from "./partners.js";
import {loadCet4Library,renderCet4Vocab, updateCet4HomeMeta} from "./cet4-lib.js";
import {setupCet4, renderCet4Practice, leaveCet4Practice, renderCet4Review, renderCet4Stats, updateCet4Home, addWordToStudy as addCet4Word} from "./cet4-features.js";
import {setupCet4Mock, renderCet4Mock, leaveCet4Mock} from "./cet4-mock.js";
import {renderCet6,mountJourney,register} from "./cet6.js";
import {renderCet6Vocab} from "./cet6-lib.js";
import {setupCet6, updateCet6Home, addWordToStudy as addCet6Word} from "./cet6-features.js";
import {DEFAULT_PROFILE, AVATAR_PRESETS, normalizeProfile, displayName, initialsOf, paintAvatar, fileToAvatar} from "./profile.js";
import {randomId} from "./compat.js";
import {emailFormatProblem} from "./email-input.js";
import {normalizeSavedData, normalizeCet4, normalizeCet6, mergeWordRecord, mergeCet4WordRecord, mergeCet4Exams, mergeCet4Draft} from "./data-compat.js";
import {analyzeWriting, analyzeSpeaking} from "./grading.js";
import {clearStore} from "./exam-library.js";
import {record, flush, showOperations} from "./operations.js";
import {createStudyClock, validDraft, minimumMs, quizPool} from "./study-session.js";
import "./supabase-config.js";
import {studio} from './studio.js';
import {setupMotion} from "./lab.js";
import "./vocabulary-extra.js";
import {dailyWordsForPlan,minutesForDailyWords,modeOrderForPlan} from "./study-plan.js";
import { quizWord, scheduleMiss, localDateKey, isAnswerCorrect, calculateNextReview, isDateDue, mergeTimestampedItems } from "./learning-engine.js";
const CORE_WORDS = [{"id": "sustainable", "word": "sustainable", "phonetic": "/səˈsteɪnəbl/", "meaning": "可持续的；能长期维持的", "type": "adjective", "category": "environment", "example": "A sustainable lifestyle can reduce our impact on the environment.", "status": "new"}, {"id": "biodiversity", "word": "biodiversity", "phonetic": "/ˌbaɪəʊdaɪˈvɜːsəti/", "meaning": "生物多样性", "type": "noun", "category": "environment", "example": "Protecting biodiversity is essential for a healthy ecosystem.", "status": "new"}, {"id": "emission", "word": "emission", "phonetic": "/ɪˈmɪʃn/", "meaning": "排放物；排放", "type": "noun", "category": "environment", "example": "Governments need to reduce carbon emissions.", "status": "new"}, {"id": "renewable", "word": "renewable", "phonetic": "/rɪˈnjuːəbl/", "meaning": "可再生的", "type": "adjective", "category": "environment", "example": "Solar power is a renewable source of energy.", "status": "new"}, {"id": "conservation", "word": "conservation", "phonetic": "/ˌkɒnsəˈveɪʃn/", "meaning": "保护；保存", "type": "noun", "category": "environment", "example": "Wildlife conservation requires long-term planning.", "status": "new"}, {"id": "ecosystem", "word": "ecosystem", "phonetic": "/ˈiːkəʊsɪstəm/", "meaning": "生态系统", "type": "noun", "category": "environment", "example": "Plastic pollution can damage the marine ecosystem.", "status": "new"}, {"id": "contamination", "word": "contamination", "phonetic": "/kənˌtæmɪˈneɪʃn/", "meaning": "污染；弄脏", "type": "noun", "category": "environment", "example": "Industrial activity may lead to water contamination.", "status": "new"}, {"id": "degradation", "word": "degradation", "phonetic": "/ˌdeɡrəˈdeɪʃn/", "meaning": "恶化；退化", "type": "noun", "category": "environment", "example": "Soil degradation threatens agricultural productivity.", "status": "new"}, {"id": "habitat", "word": "habitat", "phonetic": "/ˈhæbɪtæt/", "meaning": "栖息地", "type": "noun", "category": "environment", "example": "Deforestation destroys the natural habitat of many species.", "status": "new"}, {"id": "scarce", "word": "scarce", "phonetic": "/skeəs/", "meaning": "稀缺的；不足的", "type": "adjective", "category": "environment", "example": "Fresh water is becoming scarce in some regions.", "status": "new"}, {"id": "curriculum", "word": "curriculum", "phonetic": "/kəˈrɪkjələm/", "meaning": "课程；课程体系", "type": "noun", "category": "education", "example": "Schools should update their curriculum to meet modern needs.", "status": "new"}, {"id": "literacy", "word": "literacy", "phonetic": "/ˈlɪtərəsi/", "meaning": "读写能力；素养", "type": "noun", "category": "education", "example": "Digital literacy is increasingly important for young people.", "status": "new"}, {"id": "compulsory", "word": "compulsory", "phonetic": "/kəmˈpʌlsəri/", "meaning": "义务的；强制的", "type": "adjective", "category": "education", "example": "Some people believe that physical education should be compulsory.", "status": "new"}, {"id": "pedagogy", "word": "pedagogy", "phonetic": "/ˈpedəɡɒdʒi/", "meaning": "教学法；教育学", "type": "noun", "category": "education", "example": "Modern pedagogy often encourages active participation.", "status": "new"}, {"id": "assessment", "word": "assessment", "phonetic": "/əˈsesmənt/", "meaning": "评估；评价", "type": "noun", "category": "education", "example": "Continuous assessment can provide a fuller picture of student progress.", "status": "new"}, {"id": "attainment", "word": "attainment", "phonetic": "/əˈteɪnmənt/", "meaning": "成就；学业成绩", "type": "noun", "category": "education", "example": "Family income can influence educational attainment.", "status": "new"}, {"id": "scholarship", "word": "scholarship", "phonetic": "/ˈskɒləʃɪp/", "meaning": "奖学金；学术研究", "type": "noun", "category": "education", "example": "A scholarship can make higher education more accessible.", "status": "new"}, {"id": "vocational", "word": "vocational", "phonetic": "/vəʊˈkeɪʃənəl/", "meaning": "职业的；职业教育的", "type": "adjective", "category": "education", "example": "Vocational training can prepare students for practical careers.", "status": "new"}, {"id": "discipline", "word": "discipline", "phonetic": "/ˈdɪsəplɪn/", "meaning": "纪律；学科", "type": "noun", "category": "education", "example": "A supportive environment can help children develop self-discipline.", "status": "new"}, {"id": "comprehension", "word": "comprehension", "phonetic": "/ˌkɒmprɪˈhenʃn/", "meaning": "理解力；理解", "type": "noun", "category": "education", "example": "Reading widely can improve comprehension skills.", "status": "new"}, {"id": "inequality", "word": "inequality", "phonetic": "/ˌɪnɪˈkwɒləti/", "meaning": "不平等；不公平", "type": "noun", "category": "society", "example": "Education can play a role in reducing social inequality.", "status": "new"}, {"id": "urbanisation", "word": "urbanisation", "phonetic": "/ˌɜːbənaɪˈzeɪʃn/", "meaning": "城市化", "type": "noun", "category": "society", "example": "Rapid urbanisation can put pressure on public services.", "status": "new"}, {"id": "demographic", "word": "demographic", "phonetic": "/ˌdeməˈɡræfɪk/", "meaning": "人口统计的；人口群体", "type": "adjective", "category": "society", "example": "Demographic changes are reshaping many societies.", "status": "new"}, {"id": "migration", "word": "migration", "phonetic": "/maɪˈɡreɪʃn/", "meaning": "迁移；移居", "type": "noun", "category": "society", "example": "Rural-to-urban migration has increased in recent decades.", "status": "new"}, {"id": "cohesion", "word": "cohesion", "phonetic": "/kəʊˈhiːʒn/", "meaning": "凝聚力；团结", "type": "noun", "category": "society", "example": "Community activities can strengthen social cohesion.", "status": "new"}, {"id": "welfare", "word": "welfare", "phonetic": "/ˈwelfeə/", "meaning": "福利；福祉", "type": "noun", "category": "society", "example": "Public welfare programmes can support vulnerable families.", "status": "new"}, {"id": "diversity", "word": "diversity", "phonetic": "/daɪˈvɜːsəti/", "meaning": "多样性；差异", "type": "noun", "category": "society", "example": "Cultural diversity can enrich a community.", "status": "new"}, {"id": "marginalised", "word": "marginalised", "phonetic": "/ˈmɑːdʒɪnəlaɪzd/", "meaning": "边缘化的", "type": "adjective", "category": "society", "example": "Public policy should address the needs of marginalised groups.", "status": "new"}, {"id": "infrastructure", "word": "infrastructure", "phonetic": "/ˈɪnfrəstrʌktʃə/", "meaning": "基础设施", "type": "noun", "category": "society", "example": "Investment in infrastructure can improve regional development.", "status": "new"}, {"id": "voluntary", "word": "voluntary", "phonetic": "/ˈvɒləntri/", "meaning": "自愿的；志愿的", "type": "adjective", "category": "society", "example": "Voluntary work can help people build valuable skills.", "status": "new"}, {"id": "innovation", "word": "innovation", "phonetic": "/ˌɪnəˈveɪʃn/", "meaning": "创新；革新", "type": "noun", "category": "technology", "example": "Technological innovation has transformed the way we work.", "status": "new"}, {"id": "artificial", "word": "artificial", "phonetic": "/ˌɑːtɪˈfɪʃl/", "meaning": "人工的；人造的", "type": "adjective", "category": "technology", "example": "Artificial intelligence is changing many industries.", "status": "new"}, {"id": "automation", "word": "automation", "phonetic": "/ˌɔːtəˈmeɪʃn/", "meaning": "自动化", "type": "noun", "category": "technology", "example": "Automation may replace some routine tasks.", "status": "new"}, {"id": "privacy", "word": "privacy", "phonetic": "/ˈprɪvəsi/", "meaning": "隐私；隐私权", "type": "noun", "category": "technology", "example": "People are increasingly concerned about online privacy.", "status": "new"}, {"id": "accessible", "word": "accessible", "phonetic": "/əkˈsesəbl/", "meaning": "可获得的；易使用的", "type": "adjective", "category": "technology", "example": "Online courses make education more accessible.", "status": "new"}, {"id": "digital", "word": "digital", "phonetic": "/ˈdɪdʒɪtl/", "meaning": "数字的；数码的", "type": "adjective", "category": "technology", "example": "Digital platforms allow teams to collaborate remotely.", "status": "new"}, {"id": "efficient", "word": "efficient", "phonetic": "/ɪˈfɪʃnt/", "meaning": "高效的；效率高的", "type": "adjective", "category": "technology", "example": "New software can make public services more efficient.", "status": "new"}, {"id": "cybersecurity", "word": "cybersecurity", "phonetic": "/ˌsaɪbəsɪˈkjʊərəti/", "meaning": "网络安全", "type": "noun", "category": "technology", "example": "Cybersecurity has become a major concern for businesses.", "status": "new"}, {"id": "device", "word": "device", "phonetic": "/dɪˈvaɪs/", "meaning": "设备；装置", "type": "noun", "category": "technology", "example": "Mobile devices have changed how people access information.", "status": "new"}, {"id": "proliferation", "word": "proliferation", "phonetic": "/prəˌlɪfəˈreɪʃn/", "meaning": "激增；扩散", "type": "noun", "category": "technology", "example": "The proliferation of smartphones has changed communication.", "status": "new"}, {"id": "wellbeing", "word": "wellbeing", "phonetic": "/ˌwelˈbiːɪŋ/", "meaning": "幸福；身心健康", "type": "noun", "category": "health", "example": "Regular exercise can improve physical and mental wellbeing.", "status": "new"}, {"id": "sedentary", "word": "sedentary", "phonetic": "/ˈsedntri/", "meaning": "久坐的；缺乏运动的", "type": "adjective", "category": "health", "example": "A sedentary lifestyle may increase the risk of illness.", "status": "new"}, {"id": "prevention", "word": "prevention", "phonetic": "/prɪˈvenʃn/", "meaning": "预防；防止", "type": "noun", "category": "health", "example": "Prevention is often more effective than treatment.", "status": "new"}, {"id": "nutrition", "word": "nutrition", "phonetic": "/njuˈtrɪʃn/", "meaning": "营养；营养学", "type": "noun", "category": "health", "example": "Good nutrition is essential for children's development.", "status": "new"}, {"id": "obesity", "word": "obesity", "phonetic": "/əʊˈbiːsəti/", "meaning": "肥胖", "type": "noun", "category": "health", "example": "Public education can help address childhood obesity.", "status": "new"}, {"id": "mental", "word": "mental", "phonetic": "/ˈmentl/", "meaning": "精神的；心理的", "type": "adjective", "category": "health", "example": "Schools should pay attention to students' mental health.", "status": "new"}, {"id": "diagnosis", "word": "diagnosis", "phonetic": "/ˌdaɪəɡˈnəʊsɪs/", "meaning": "诊断；判断", "type": "noun", "category": "health", "example": "Early diagnosis can improve treatment outcomes.", "status": "new"}, {"id": "outbreak", "word": "outbreak", "phonetic": "/ˈaʊtbreɪk/", "meaning": "（疾病等）爆发", "type": "noun", "category": "health", "example": "Public health systems need to respond quickly to an outbreak.", "status": "new"}, {"id": "chronic", "word": "chronic", "phonetic": "/ˈkrɒnɪk/", "meaning": "慢性的；长期的", "type": "adjective", "category": "health", "example": "Chronic stress can affect both sleep and concentration.", "status": "new"}, {"id": "preventive", "word": "preventive", "phonetic": "/prɪˈventɪv/", "meaning": "预防性的", "type": "adjective", "category": "health", "example": "Preventive healthcare can reduce long-term costs.", "status": "new"}, {"id": "allocate", "word": "allocate", "phonetic": "/ˈæləkeɪt/", "meaning": "分配；拨出（资源、时间等）", "type": "verb", "category": "economy", "example": "The government should allocate more funds to public transport.", "status": "new"}, {"id": "consumption", "word": "consumption", "phonetic": "/kənˈsʌmpʃn/", "meaning": "消费；消耗量", "type": "noun", "category": "economy", "example": "Reducing energy consumption is a key environmental goal.", "status": "new"}, {"id": "expenditure", "word": "expenditure", "phonetic": "/ɪkˈspendɪtʃə/", "meaning": "支出；花费", "type": "noun", "category": "economy", "example": "Public expenditure on education has increased.", "status": "new"}, {"id": "incentive", "word": "incentive", "phonetic": "/ɪnˈsentɪv/", "meaning": "激励；鼓励措施", "type": "noun", "category": "economy", "example": "Tax incentives may encourage companies to invest in research.", "status": "new"}, {"id": "productivity", "word": "productivity", "phonetic": "/ˌprɒdʌkˈtɪvəti/", "meaning": "生产力；生产率", "type": "noun", "category": "economy", "example": "Flexible working arrangements may improve productivity.", "status": "new"}, {"id": "affluent", "word": "affluent", "phonetic": "/ˈæfluənt/", "meaning": "富裕的；丰富的", "type": "adjective", "category": "economy", "example": "Affluent societies often have higher levels of consumption.", "status": "new"}, {"id": "subsidy", "word": "subsidy", "phonetic": "/ˈsʌbsədi/", "meaning": "补贴；津贴", "type": "noun", "category": "economy", "example": "A subsidy can make public transport more affordable.", "status": "new"}, {"id": "entrepreneur", "word": "entrepreneur", "phonetic": "/ˌɒntrəprəˈnɜː/", "meaning": "企业家；创业者", "type": "noun", "category": "economy", "example": "An entrepreneur may create jobs through a new business.", "status": "new"}, {"id": "revenue", "word": "revenue", "phonetic": "/ˈrevənjuː/", "meaning": "收入；税收", "type": "noun", "category": "economy", "example": "Tourism can generate significant revenue for local communities.", "status": "new"}, {"id": "inflation", "word": "inflation", "phonetic": "/ɪnˈfleɪʃn/", "meaning": "通货膨胀", "type": "noun", "category": "economy", "example": "High inflation can reduce household purchasing power.", "status": "new"}, {"id": "significant", "word": "significant", "phonetic": "/sɪɡˈnɪfɪkənt/", "meaning": "重要的；显著的", "type": "adjective", "category": "society", "example": "There has been a significant increase in the cost of living.", "status": "new"}, {"id": "conventional", "word": "conventional", "phonetic": "/kənˈvenʃənl/", "meaning": "传统的；常规的", "type": "adjective", "category": "education", "example": "Some students prefer conventional classroom learning.", "status": "new"}, {"id": "contribute", "word": "contribute", "phonetic": "/kənˈtrɪbjuːt/", "meaning": "贡献；促成", "type": "verb", "category": "society", "example": "Public transport can contribute to lower urban pollution.", "status": "new"}, {"id": "consequence", "word": "consequence", "phonetic": "/ˈkɒnsɪkwəns/", "meaning": "结果；后果", "type": "noun", "category": "society", "example": "Every policy decision may have unintended consequences.", "status": "new"}, {"id": "considerable", "word": "considerable", "phonetic": "/kənˈsɪdərəbl/", "meaning": "相当大的；可观的", "type": "adjective", "category": "economy", "example": "The project requires considerable financial investment.", "status": "new"}, {"id": "crucial", "word": "crucial", "phonetic": "/ˈkruːʃl/", "meaning": "至关重要的", "type": "adjective", "category": "education", "example": "Parental support is crucial to a child's development.", "status": "new"}, {"id": "demonstrate", "word": "demonstrate", "phonetic": "/ˈdemənstreɪt/", "meaning": "证明；展示", "type": "verb", "category": "education", "example": "The findings demonstrate the value of early intervention.", "status": "new"}, {"id": "enhance", "word": "enhance", "phonetic": "/ɪnˈhɑːns/", "meaning": "提高；增强", "type": "verb", "category": "technology", "example": "Technology can enhance the learning experience.", "status": "new"}, {"id": "establish", "word": "establish", "phonetic": "/ɪˈstæblɪʃ/", "meaning": "建立；确立", "type": "verb", "category": "society", "example": "Governments should establish clear environmental standards.", "status": "new"}, {"id": "inevitable", "word": "inevitable", "phonetic": "/ɪnˈevɪtəbl/", "meaning": "不可避免的", "type": "adjective", "category": "technology", "example": "Some changes in the workplace may be inevitable.", "status": "new"}, {"id": "maintain", "word": "maintain", "phonetic": "/meɪnˈteɪn/", "meaning": "维持；保持", "type": "verb", "category": "health", "example": "It is important to maintain a balanced diet.", "status": "new"}, {"id": "obtain", "word": "obtain", "phonetic": "/əbˈteɪn/", "meaning": "获得；取得", "type": "verb", "category": "education", "example": "Students can obtain useful information from reliable sources.", "status": "new"}, {"id": "prioritise", "word": "prioritise", "phonetic": "/praɪˈɒrətaɪz/", "meaning": "优先考虑", "type": "verb", "category": "society", "example": "Cities should prioritise safe and affordable transport.", "status": "new"}];
const BUILTIN_WORDS = [...CORE_WORDS, ...(window.VOCAB_EXTRA_WORDS || [])];
const CATEGORY = {environment:"环境与生态",education:"教育与学习",society:"社会与城市",technology:"科技与创新",health:"健康与生活",economy:"经济与消费",school:"高中词汇",school_core:"高中核心",school_cog:"高中认知",school_basic:"高中基础",ielts_basic:"雅思基础",ielts_core:"雅思核心",ielts_advanced:"雅思进阶"};

const DIFFICULTY_LABEL={beginner:"入门",intermediate:"进阶",advanced:"高阶"};
const DIFFICULTY_GROUPS={
  beginner:["significant","contribute","consequence","considerable","crucial","demonstrate","enhance","establish","maintain","obtain","prioritise","digital","device","efficient","mental","nutrition","prevention","migration","diversity","welfare","allocate","consumption","revenue","inflation","incentive"],
  intermediate:["sustainable","emission","renewable","conservation","ecosystem","habitat","scarce","curriculum","literacy","compulsory","assessment","scholarship","discipline","inequality","urbanisation","cohesion","infrastructure","voluntary","innovation","artificial","automation","privacy","accessible","cybersecurity","wellbeing","sedentary","obesity","diagnosis","outbreak","chronic","expenditure","productivity"],
  advanced:["biodiversity","contamination","degradation","pedagogy","attainment","vocational","comprehension","demographic","marginalised","proliferation","preventive","affluent","subsidy","entrepreneur","conventional","inevitable"]
};
for(const w of BUILTIN_WORDS){w.difficulty=Object.entries(DIFFICULTY_GROUPS).find(([,ids])=>ids.includes(w.id))?.[0]||w.difficulty||"intermediate";}

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const todayKey = () => localDateKey();
import {attempts,quizKey,mergeQuizzes,guestProgress,updateBusy} from "./progress.js";
import {storageKey, syncState, deleteState, MissingCloudState} from "./account-sync.js";
let localRevision=0, deletingCloud=false;
let dataLoadCorrupt=false, switching=false, accountEpoch=0;
let STORAGE_KEY=storageKey(null);
let data = freshData();
let WORDS = [...BUILTIN_WORDS, ...(data.customWords || [])];
let wordPacksPromise = null, wordPacksLoaded = false;
function ensureWordPacks(){
  if (wordPacksPromise) return wordPacksPromise;
  wordPacksPromise = (async () => {
    try {
      await Promise.all([import("./vocabulary-highschool.js"), import("./vocabulary-ielts.js")]);
      const packs = [...(window.VOCAB_HIGHSCHOOL_WORDS || []), ...(window.VOCAB_IELTS_WORDS || [])];
      const known = new Set(WORDS.map(w => w.word.toLowerCase()));
      const fresh = [];
      for (const w of packs) {
        const key = String(w.word || "").toLowerCase();
        if (!key || known.has(key)) continue;
        known.add(key);
        w.difficulty = w.difficulty || "intermediate";
        fresh.push(w);
      }
      BUILTIN_WORDS.push(...fresh);
      WORDS.push(...fresh);
      wordPacksLoaded = true;
      try { if(!editingExam())renderAll(); } catch {}
    } catch (error) {
      wordPacksPromise=null;
      console.warn("Word packs unavailable", error);
    }
  })();
  return wordPacksPromise;
}
let editingWordId = null;
let currentView = "home", sessionWords = [], sessionIndex = 0, studyMode = "recognition", currentWordMode = 0, toastTimer, answerAttempts = 0, answerPending = false, answerCommitted = false;
const STUDY_SEQUENCE=["recognition","listening","typing"];
const studyOrder=()=>modeOrderForPlan(data.journey?.["ielts-plan"]?.value);
const STUDY_MODE_NAMES={recognition:"看词记忆",listening:"听发音拼词",typing:"看意思拼单词"};
const APP_VERSION=typeof __APP_VERSION__!=="undefined"?__APP_VERSION__:"dev";
let supabaseClient = null, currentUser = null, syncTimer = null, cloudInit = null, syncQueue = Promise.resolve();
let recoveryMode=false, pendingProfilePrompt=false;

let studyClock = null, extraPractice = false, studyGeneration = 0;

function freshCet4(){return {words:{},daily:{},practice:{},writing:{},translation:{},mistakes:[],plan:[],examDate:"",streak:0,lastStudy:"",exams:[],mockDraft:null};}
function freshCet6(){return {words:{},daily:{},streak:0,lastStudy:""};}
function currentGoal(){return dailyWordsForPlan(data.journey?.["ielts-plan"]?.value,Number(data.goal)||20)}
function freshData(){return {sessions:{},quizzes:{},words:{},customWords:[],deletedCustomWords:{},daily:{},goal:20,streak:0,lastStudy:"",history:[],aiGrades:[],examArchive:[],examEntries:{},cet4:freshCet4(),cet6:freshCet6(),profile:{...DEFAULT_PROFILE},updatedAt:"1970-01-01T00:00:00.000Z"};}
function loadData(){
  try {
    const raw=JSON.parse(localStorage.getItem(STORAGE_KEY)??"{}");
    if(!raw||typeof raw!=="object"||Array.isArray(raw))throw Error("Invalid local state");
    const saved=normalizeSavedData(raw);
    return {...freshData(),...saved,words:saved.words||{},customWords:saved.customWords||[],deletedCustomWords:saved.deletedCustomWords||{},daily:saved.daily||{},history:saved.history||[],aiGrades:saved.aiGrades||[],examArchive:saved.examArchive||[],examEntries:saved.examEntries||{},cet4:(()=>{const c=normalizeCet4(saved.cet4);return {...freshCet4(),...c,words:{...(c.words||{})},daily:{...(c.daily||{})},practice:{...(c.practice||{})},writing:{...(c.writing||{})},translation:{...(c.translation||{})},mistakes:c.mistakes||[],plan:c.plan||[],exams:c.exams||[],mockDraft:c.mockDraft||null};})(),cet6:(()=>{const c=normalizeCet6(saved.cet6);return {...freshCet6(),words:{...(c.words||{})},daily:{...(c.daily||{})},streak:c.streak||0,lastStudy:c.lastStudy||""};})(),profile:normalizeProfile(saved.profile)};
  }
  catch(e){
    dataLoadCorrupt=true;
    try{localStorage.setItem(STORAGE_KEY+"-corrupt-backup",localStorage.getItem(STORAGE_KEY)||"");}catch{}
    return freshData();
  }
}
function saveData(sync=true){
  if(switching)return false;
  if(dataLoadCorrupt){toast("本机记录异常，已暂停保存，请先导出备份");return false;}
  if(sync){localRevision++;data.updatedAt=new Date().toISOString();}
  let persisted=true;
  data.customWords = Array.isArray(data.customWords) ? data.customWords : [];
  try{
    localStorage.setItem(STORAGE_KEY,JSON.stringify(data));
  }catch(error){
    persisted=false;
    console.error("Unable to persist Vocab IELTS data",error);
    const toastNode=document.querySelector("#toast");
    if(toastNode){toastNode.textContent="本机存储空间不足，请先导出备份";toastNode.classList.add("show");}
  }
  if(sync) scheduleCloudSync();
  return persisted;
}
const EMPTY_WORD_STATE = Object.freeze({status:"new",saved:false,seen:0,repetitions:0,intervalDays:0,ease:2.5,dueAt:null,updatedAt:""});
function wordState(w){return data.words[w.id]||EMPTY_WORD_STATE;}
function updateWord(id,patch){
  const old=data.words[id]||{status:"new",saved:false,seen:0,repetitions:0,intervalDays:0,ease:2.5,dueAt:null};
  const learningKeys=["status","seen","repetitions","intervalDays","ease","dueAt","lastSeen","modes"];
  const learning=Object.keys(patch||{}).some(key=>learningKeys.includes(key));
  data.words[id]={...old,...patch,updatedAt:new Date().toISOString(),...(learning?{progressAt:new Date().toISOString()}:{})};saveData();renderAll();
}
function wordModes(w){
  const st=wordState(w);
  if(st.modes)return {recognition:!!st.modes.recognition,listening:!!st.modes.listening,typing:!!st.modes.typing};
  // 旧版本已掌握的单词默认视为三模式已通过，避免复习时降级。
  return st.status==="mastered"?{recognition:true,listening:true,typing:true}:{recognition:false,listening:false,typing:false};
}
function touchWord(w){
  const today=todayKey();
  data.daily[today]=data.daily[today]||[];
  if(!data.daily[today].includes(w.id))data.daily[today].push(w.id);
  if(data.lastStudy!==today){
    const yesterday=new Date();yesterday.setDate(yesterday.getDate()-1);
    data.streak=data.lastStudy===localDateKey(yesterday)?(data.streak||0)+1:1;
    data.lastStudy=today;
  }
  data.history=[w.id,...(data.history||[]).filter(x=>x!==w.id)].slice(0,10);
}
let missedOnCard=false;
function markCardMiss(word){
  if(missedOnCard)return;
  missedOnCard=true;
  data.words[word.id]=scheduleMiss(wordState(word));
  saveData();
  checkpoint(true);
}
function markModePass(w,mode){
  const old=wordState(w), modes={...wordModes(w),[mode]:true};
  const complete=STUDY_SEQUENCE.every(key=>modes[key]);
  const now=new Date();
  if(complete&&missedOnCard){
    data.words[w.id]={...old,modes};
  }else if(complete){
    const next=calculateNextReview({...old,modes},"good",now);
    data.words[w.id]={...old,...next,modes,status:"mastered",masteredAt:now.toISOString(),progressAt:now.toISOString()};
  }else{
    data.words[w.id]={...old,modes,status:"learning",updatedAt:now.toISOString(),progressAt:now.toISOString()};
  }
  touchWord(w);
  saveData();
  renderAll();
  return complete;
}
function autoSpeakWord(word){
  if(!("speechSynthesis" in window))return;
  // 自动发音不弹错误提示，避免每个词都打扰；用户主动点喇叭仍会提示。
  try{speakText(word,.92,undefined,()=>{});}catch{/* 忽略 */}
}
function markStudy(w,rating){
  const old=wordState(w), now=new Date();
  const next=calculateNextReview(old,rating,now);
  data.words[w.id]={...old,...next};
  const today=todayKey();
  data.daily[today]=data.daily[today]||[];
  if(!data.daily[today].includes(w.id))data.daily[today].push(w.id);
  if(data.lastStudy!==today){
    const yesterday=new Date();yesterday.setDate(yesterday.getDate()-1);
    data.streak=data.lastStudy===localDateKey(yesterday)?(data.streak||0)+1:1;
    data.lastStudy=today;
  }
  data.history=[w.id,...(data.history||[]).filter(x=>x!==w.id)].slice(0,10);
  saveData();
}
function dueWords(){const now=new Date();return WORDS.filter(w=>{const due=wordState(w).dueAt;return due&&isDateDue(due,now);});}
const diagKey=()=>STORAGE_KEY+":diag";
function diagRead(){try{const v=JSON.parse(localStorage.getItem(diagKey())||'[]');return Array.isArray(v)?v:[];}catch{return[];}}
function diagPush(type,detail){
 try{
  const log=diagRead();log.push({at:new Date().toISOString(),type,detail:String(detail??'').slice(0,400)});
  while(log.length>60)log.shift();
  localStorage.setItem(diagKey(),JSON.stringify(log));
  remoteReport(type,detail);
 }catch{}
}
const REMOTE_KEY='vocab-ielts-device-id';
let lastRemoteAt=0,remoteSent=0;
function remoteDeviceId(){
 try{let v=localStorage.getItem(REMOTE_KEY);if(!v){v=randomId();localStorage.setItem(REMOTE_KEY,v);}return v;}catch{return 'unknown';}
}
function remoteReport(type,detail){
 try{
  const cfg=window.VOCAB_SUPABASE_CONFIG;
  if(!cfg||!cfg.url||!cfg.anonKey||!navigator.onLine||remoteSent>=30)return;
  const now=Date.now();
  if(now-lastRemoteAt<3000)return;
  lastRemoteAt=now;remoteSent++;
  fetch(cfg.url+'/rest/v1/client_events',{
   method:'POST',keepalive:true,
   headers:{apikey:cfg.anonKey,Authorization:'Bearer '+cfg.anonKey,'Content-Type':'application/json','Prefer':'return=minimal'},
   body:JSON.stringify([{device_id:remoteDeviceId(),type:String(type).slice(0,40),detail:String(detail??'').slice(0,500),page:location.pathname,ua:navigator.userAgent.slice(0,300)}])
  }).catch(()=>{});
 }catch{}
}
window.__remoteReport=remoteReport;
window.__diag=diagPush;
window.addEventListener('error',e=>diagPush('error',`${e.message||'unknown'} @ ${(e.filename||'').split('/').pop()}:${e.lineno||''}`));
window.addEventListener('unhandledrejection',e=>diagPush('rejection',(e.reason&&e.reason.message)||String(e.reason||'unknown')));
function diagnosticsText(){
 const log=diagRead();
 let voices=0;try{voices=speechSynthesis.getVoices().filter(v=>/^en(?:$|[-_])/i.test(v.lang)).length;}catch{}
 return [
  `app: ${APP_VERSION}`,
  `time: ${new Date().toISOString()}`,
  `url: ${location.href}`,
  `ua: ${navigator.userAgent}`,
  `lang: ${navigator.language}`,
  `online: ${navigator.onLine}`,
  `standalone: ${matchMedia('(display-mode: standalone)').matches}`,
  `speechVoices: ${voices}`,
  '--- recent events ---',
  ...log.slice(-20).map(x=>`[${x.at}] ${x.type}: ${x.detail}`)
 ].join('\n');
}
function toast(msg){const el=$("#toast");el.textContent=msg;el.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove("show"),2200);}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function difficultyOf(w){return Object.prototype.hasOwnProperty.call(DIFFICULTY_LABEL,w.difficulty)?w.difficulty:"intermediate";}
function difficultyText(w){return DIFFICULTY_LABEL[difficultyOf(w)]||"进阶";}
function findUnfinishedMock(){
 const entries=data.examEntries||{};
 for(const [key,value] of Object.entries(entries)){
  const match=key.match(/mock-v1\/(listening|reading|writing|speaking)$/);
  if(!match||!value||value.done)continue;
  if(!value.end&&!(Array.isArray(value.answers)&&value.answers.length))continue;
  return {subject:match[1],entry:value};
 }
 return null;
}
function renderPracticeHub(){
 const resume=document.getElementById("practice-hub-resume");
 if(!resume)return;
 resume.replaceChildren();
 const unfinished=findUnfinishedMock();
 if(!unfinished)return;
 const labels={listening:"听力",reading:"阅读",writing:"写作",speaking:"口语"};
 const card=document.createElement("article");card.className="practice-resume-card";
 const copy=document.createElement("div");
 const eyebrow=document.createElement("div");eyebrow.className="eyebrow";eyebrow.textContent="UNFINISHED MOCK";
 const title=document.createElement("strong");title.textContent=`继续${labels[unfinished.subject]||"单科"}模考`;
 const hint=document.createElement("small");hint.textContent="上次的试卷和作答还在，直接回到作答页。";
 copy.append(eyebrow,title,hint);
 const btn=document.createElement("button");btn.type="button";btn.className="primary-button";btn.textContent="继续模考 →";
 btn.addEventListener("click",()=>{setView("mock");setTimeout(()=>openMockSubject(unfinished.subject),0);});
 card.append(copy,btn);resume.append(card);
}
function applyDeepLink(attempt=0){
 const params=new URLSearchParams(location.search);
 const view=params.get("view");
 if(!view||!renderers[view])return;
 if(attempt<20&&(document.querySelector(".modal-backdrop.open")||document.querySelector("#service-gate.open"))){
  setTimeout(()=>applyDeepLink(attempt+1),500);return;
 }
 setView(view);
 if(view==="partners"&&params.get("tab")==="messages")openPartnerInbox();
 try{const clean=new URL(location.href);clean.searchParams.delete("view");clean.searchParams.delete("tab");history.replaceState(null,"",clean.pathname+clean.search+clean.hash);}catch{}
}
function setView(view){
  setViewNow(view);
}
function setViewNow(view){
  if(currentView==="practice"&&view!=="practice")leaveExam();
  if(currentView==="mock"&&view!=="mock")stopMock();
  if(currentView==="cet4-practice"&&view!=="cet4-practice")leaveCet4Practice();
  if(currentView==="cet4-mock"&&view!=="cet4-mock")leaveCet4Mock();
  if(view==="partners"&&!supabaseClient&&hasCloudConfig())startCloud().then(()=>refreshPartners()).catch(()=>{});
  if(!wordPacksLoaded && (view==="library" || view==="review")) ensureWordPacks().then(()=>{ if(currentView===view) renderCurrentView(); });
  currentView=view;$$(".view").forEach(el=>el.classList.toggle("active",el.id===`view-${view}`));
  $$(".nav-item[data-view],.mobile-nav-item[data-view]").forEach(el=>el.classList.toggle("active",el.dataset.view===view));
  const names={home:"今日学习",library:"单词库",review:"复习计划",stats:"学习统计",practice:"真题练习","practice-hub":"练习",mock:"单科模考",archive:"过往真题",partners:"学习伙伴",cet4:"四级首页","cet4-vocab":"四级词汇","cet4-practice":"四级练习","cet4-mock":"全真模考","cet4-review":"冲刺复盘","cet4-stats":"四级统计","cet6":"六级首页","cet6-vocab":"六级词汇"};$("#crumb-current").textContent=names[view];
  renderCurrentView(); window.scrollTo(0,0);
  if(deferredSync&&!editingExam())scheduleCloudSync();
  setTimeout(applyPendingAutoUpdate,50);
}
function renderCet6Home(){renderCet6();updateCet6Home()}
const renderers={home:renderHome,library:renderLibrary,review:renderReview,stats:renderStats,practice:renderExam,"practice-hub":renderPracticeHub,mock:renderMock,archive:renderArchive,partners:renderPartners,cet4:renderCet4,"cet4-vocab":renderCet4Vocab,"cet4-practice":renderCet4Practice,"cet4-mock":renderCet4Mock,"cet4-review":renderCet4Review,"cet4-stats":renderCet4Stats,cet6:renderCet6Home,"cet6-vocab":renderCet6Vocab};
function renderCurrentView(){
  renderers[currentView]?.();
  if(currentView!=="home"&&currentView!=="review") updateReviewBadge();
}
function updateReviewBadge(count=dueWords().length){$("#review-count").textContent=count;}
function renderAll(){renderCurrentView();try{refreshExamArchive();}catch{}}
function todayStudyMs(){
 return Object.values(data.sessions||{}).filter(s=>s&&s.day===todayKey()).reduce((sum,s)=>sum+(Number(s.ms)||0),0);
}
function homeNextState(due=dueWords().length,pool=dailyPool().length){
 const draft=!studyClock&&readStudyDraft();
 if(draft)return {action:"resume",label:"继续学习",hint:"上次有效学习 "+timerText(draft.ms)+" · 第 "+(draft.index+1)+" / "+draft.ids.length+" 词"};
 const learned=(data.daily[todayKey()]||[]).length;
 const quiz=data.quizzes?.[todayKey()];
 const minutes=Math.floor(todayStudyMs()/60000);
 if(quiz){
  const answered=quiz.answers.length;
  return {action:"quiz",label:answered>=quiz.questions.length?"查看今日小测成绩":"继续今日小测",hint:`今日小测 ${answered}/${quiz.questions.length} 题 · 有效学习 ${minutes} 分钟`};
 }
 if(quizReady()&&pool===15){
  return {action:"quiz",label:"开始今日小测",hint:`有效学习 ${minutes} 分钟 · 今日新词 ${learned}/${currentGoal()} · 小测已解锁（15 题）`};
 }
 if(learned<currentGoal()){
  return {action:"learn",label:learned?"继续背词":"开始今日学习",hint:`有效学习 ${minutes}/10 分钟 · 今日新词 ${learned}/${currentGoal()} · 小测还需 ${Math.max(0,15-pool)} 个词`};
 }
 if(due>0){
  return {action:"review",label:`开始复习 ${due} 词`,hint:`有效学习 ${minutes}/10 分钟 · 到期复习 ${due} 词`};
 }
 return {action:"learn",label:"继续背词",hint:`有效学习 ${minutes}/10 分钟 · 小测还需 ${Math.max(0,15-pool)} 个词`};
}
function startDailyStudy(){
 const fresh=[];
 for(const w of WORDS){if(wordState(w).seen===0)fresh.push(w);if(fresh.length===10)break;}
 openStudy(fresh.length?fresh:dueWords().slice(0,10));
}
function runHomeAction(){
 const state=homeNextState();
 if(state.action==="resume")return resumeStudy();
 if(state.action==="quiz")openQuiz();
 else if(state.action==="review")startReview();
 else startDailyStudy();
}
function renderHome(){
  const poolSize=dailyPool().length;
  renderQuizEntry(poolSize);
  const today=data.daily[todayKey()]||[],learned=today.length,mastered=WORDS.filter(w=>wordState(w).status==="mastered").length;
  $("#today-learned").textContent=learned;$("#goal-number").textContent=currentGoal();$("#today-progress").style.width=Math.min(100,learned/currentGoal()*100)+"%";
  $("#goal-hint").textContent=learned>=currentGoal()?"今日目标已达成":`距离今日目标还差 ${Math.max(0,currentGoal()-learned)} 个词`;
  $("#mastered-total").textContent=mastered;$("#streak-total").textContent=data.streak||0;
  const dueCount=dueWords().length;
  const heroLearned=$("#hero-learned");if(heroLearned)heroLearned.textContent=learned;
  const ring=$("#hero-ring");
  if(ring){const circumference=2*Math.PI*86;ring.style.strokeDasharray=String(circumference);ring.style.strokeDashoffset=String(circumference*(1-Math.min(1,learned/Math.max(1,currentGoal()))));}
  const next=homeNextState(dueCount,poolSize);
  const nextBtn=$("#start-learning");
  if(nextBtn){nextBtn.replaceChildren(next.label+" ",Object.assign(document.createElement("span"),{textContent:"→"}));nextBtn.dataset.action=next.action;}
  const hint=$("#home-next-hint");if(hint)hint.textContent=next.hint;
  const quickReview=$("#quick-review-count");if(quickReview)quickReview.textContent=dueCount;
  const recent=[];for(const id of data.history||[]){const word=WORDS.find(w=>w.id===id);if(word)recent.push(word);if(recent.length===4)break;}
  $("#recent-list").innerHTML=recent.length?recent.map(w=>{const s=statusClass(wordState(w).status);return `<div class="recent-row"><span class="recent-word">${escapeHtml(w.word)}</span><span class="recent-meaning">${escapeHtml(w.meaning)}</span><span class="status-chip ${s}">${statusText(s)}</span></div>`}).join(""):`<div class="empty-state">你的学习记录会显示在这里。先从今天的第一个单词开始吧。</div>`;
  updateReviewBadge(dueCount);
}
function statusClass(s){return s==="mastered"||s==="learning"?s:"new";}
function statusText(s){return s==="mastered"?"已掌握":s==="learning"?"学习中":"未学习";}
function cardHTML(w){
  const s=wordState(w);
  const custom=(w.custom===true),id=escapeHtml(w.id),level=difficultyOf(w);
  return `<article class="word-card" data-word="${id}"><div class="word-card-top"><span class="word-category">${custom?(w.category==="school"?"高中词汇":"我的词本"):escapeHtml((CATEGORY[w.category]||"未分类").toUpperCase())}</span><div class="word-card-tools">${custom?`<button class="mini-tool" data-edit-word="${id}" aria-label="编辑">✎</button><button class="mini-tool danger" data-delete-word="${id}" aria-label="删除">×</button>`:""}<button class="favorite-button ${s.saved?"saved":""}" data-fav="${id}" aria-label="收藏">${s.saved?"♥":"♡"}</button></div></div><div class="word-card-level level-${level}">${difficultyText(w)}</div><h3>${escapeHtml(w.word)}</h3><div class="phonetic">${escapeHtml(w.phonetic||"")} · ${escapeHtml(w.type||"")}</div><div class="meaning">${escapeHtml(w.meaning)}</div><div class="word-card-bottom"><small>${statusText(s.status)}</small><span>查看详情 →</span></div></article>`;
}
const LIBRARY_PAGE_SIZE=24;
let libraryPage=0, reviewPage=0, librarySearchTimer;
const searchTextCache=new WeakMap();
function filterLibrary(){
  const q=$("#search-input").value.trim().toLowerCase(),cat=$("#category-filter").value,status=$("#status-filter").value,difficulty=$("#difficulty-filter").value;
  return WORDS.filter(w=>{
    if(cat!=="all"&&w.category!==cat||difficulty!=="all"&&difficultyOf(w)!==difficulty)return false;
    if(status!=="all"){const state=wordState(w);if(status==="saved"?!state.saved:state.status!==status)return false;}
    if(!q)return true;
    if(!searchTextCache.has(w))searchTextCache.set(w,[w.word,w.meaning,CATEGORY[w.category]].join(" ").toLowerCase());
    return searchTextCache.get(w).includes(q);
  });
}
function renderPagedGrid(prefix,list,page,emptyText){
  const grid=$(prefix==="library"?"#word-grid":"#review-grid");
  const pages=Math.max(1,Math.ceil(list.length/LIBRARY_PAGE_SIZE));
  page=Math.max(0,Math.min(page,pages-1));
  const start=page*LIBRARY_PAGE_SIZE;
  const focused=document.activeElement?.dataset.fav;
  grid.innerHTML=list.length?list.slice(start,start+LIBRARY_PAGE_SIZE).map(cardHTML).join(""):`<div class="empty-state">${escapeHtml(emptyText)}</div>`;
  if(focused&&document.activeElement===document.body){
    [...grid.querySelectorAll("[data-fav]")].find(button=>button.dataset.fav===focused)?.focus({preventScroll:true});
  }
  $(`#${prefix}-pager`).classList.toggle("hidden",pages===1);
  $(`#${prefix}-prev`).disabled=page===0;
  $(`#${prefix}-next`).disabled=page===pages-1;
  $(`#${prefix}-page`).textContent=`第 ${page+1} / ${pages} 页`;
  return page;
}
function renderLibrary(){
  const list=filterLibrary();
  $("#library-count").textContent=`${list.length} / ${WORDS.length} 个词汇`;
  libraryPage=renderPagedGrid("library",list,libraryPage,"没有找到符合条件的单词，试试其他关键词。");
}
function resetLibrarySearch(){
  clearTimeout(librarySearchTimer);libraryPage=0;renderLibrary();
}
function renderReview(){
  const list=dueWords(),upcoming=WORDS.filter(w=>{const s=wordState(w);return s.dueAt&&new Date(s.dueAt)>Date.now();}).length;
  $("#review-total").textContent=list.length;$("#review-title").textContent=list.length?`今天有 ${list.length} 个词需要复习`:"今天暂时没有到期复习";
  $("#review-desc").textContent=list.length?"按记忆间隔安排复习，先处理到期的词汇。":upcoming?`还有 ${upcoming} 个词已安排在之后复习。也可以继续学习新词。`:"开始学习并完成第一次练习，系统就会为你安排复习。";
  reviewPage=renderPagedGrid("review",list,reviewPage,"当前没有到期词汇。你可以继续学习新单词，系统会自动安排下一次复习。");
 const startBtn=$("#start-review");
 if(startBtn){startBtn.disabled=!list.length;startBtn.textContent=list.length?`开始复习 ${list.length} 词`:"暂无到期词汇";}
 updateReviewBadge(list.length);
}
function recordAiGrade(entry){
 if(!entry||!Number.isFinite(Number(entry.band)))return;
 const record={...entry,at:Number(entry.at)||Date.now(),band:Number(entry.band),kind:entry.kind==='speaking'?'speaking':'writing',source:entry.source||'练习'};
 data.aiGrades=[record,...(Array.isArray(data.aiGrades)?data.aiGrades:[])].slice(0,40);
 saveData();
 if(currentView==='stats')renderAiHistory();
 try{toast(`AI 批改已记录：Band ${record.band.toFixed(1)}`);}catch{}
}
window.__recordAiGrade=recordAiGrade;
function renderAiHistory(){
 const box=$("#ai-grade-history");
 if(!box)return;
 box.replaceChildren();
 const grades=(data.aiGrades||[]).slice(0,8);
 if(!grades.length){
  const p=document.createElement("p");p.className="empty-state";p.textContent="还没有 AI 批改记录：在写作练习/模考里点「AI 批改」后会记在这里。";box.append(p);
  return;
 }
 const list=document.createElement("div");list.className="ai-history-list";
 grades.forEach(g=>{
  const row=document.createElement("div");row.className="ai-history-row";
  const left=document.createElement("div");
  const title=document.createElement("strong");title.textContent=`${g.kind==="speaking"?"口语":"写作"} · Band ${Number(g.band).toFixed(1)}`;
  const meta=document.createElement("small");meta.textContent=`${new Date(g.at).toLocaleString("zh-CN")} · ${g.source||"练习"}${g.summary?" · "+String(g.summary).slice(0,40):""}`;
  left.append(title,meta);
  const badge=document.createElement("span");badge.className="ai-band-badge";badge.textContent=Number(g.band).toFixed(1);
  row.append(left,badge);list.append(row);
 });
 box.append(list);
 const writing=(data.aiGrades||[]).filter(g=>g.kind==="writing").slice(0,10).reverse();
 if(writing.length>=2){
  const trend=document.createElement("p");trend.className="ai-history-trend";
  const first=writing[0].band,last=writing[writing.length-1].band,diff=Math.round((last-first)*10)/10;
  trend.textContent=`写作 AI 批改趋势：${first.toFixed(1)} → ${last.toFixed(1)}（${diff>=0?"+":""}${diff.toFixed(1)}）`;
  box.append(trend);
 }
}
function renderStats(){
  const counts={mastered:0,learning:0,new:0};WORDS.forEach(w=>counts[wordState(w).status]++);
  $("#stat-total").textContent=WORDS.filter(w=>wordState(w).seen>0).length;$("#stat-mastered").textContent=counts.mastered;$("#stat-saved").textContent=WORDS.filter(w=>wordState(w).saved).length;
  $("#bar-mastered-label").textContent=counts.mastered;$("#bar-learning-label").textContent=counts.learning;$("#bar-new-label").textContent=counts.new;
  ["mastered","learning","new"].forEach(k=>$("#bar-"+k).style.width=(counts[k]/WORDS.length*100)+"%");
  renderAiHistory();
}
function startReview(){
 const due=dueWords();
 if(!due.length){toast("今天没有到期复习词，先学新词吧");return;}
 openStudy(due.slice(0,20));
}
let studyPaused=false,advanceWord=false,studyDay="",lastDraftMs=-1;
const draftKey=()=>STORAGE_KEY+":study-draft";
function clearStudyDraft(){
  try{sessionStorage.removeItem(draftKey());}catch{}
}
function readStudyDraft(){
  try{
    const draft=JSON.parse(sessionStorage.getItem(draftKey()));
    if(validDraft(draft,todayKey()))return draft;
  }catch{}
  return null;
}
function checkpoint(force=false){
  if(!studyClock||switching||studyDay!==todayKey()||(studyPaused&&studyClock.read()>=minimumMs))return;
  const ms=Math.floor(studyClock.read());
  if(!force&&ms-lastDraftMs<2000)return;
  const draft={day:studyDay,ms,ids:sessionWords.map(w=>w.id),index:sessionIndex,
    mode:currentWordMode,extra:extraPractice,missed:missedOnCard};
  if(answerCommitted&&sessionIndex<sessionWords.length){
    if(advanceWord){
      draft.index++;draft.mode=0;draft.missed=false;
    }else draft.mode++;
  }
  if(draft.index>=draft.ids.length){
    draft.index=0;draft.mode=0;draft.extra=true;draft.missed=false;
  }
  try{sessionStorage.setItem(draftKey(),JSON.stringify(draft));lastDraftMs=ms;}
  catch{if(lastDraftMs<0)toast("浏览器无法保存本次计时，请避免刷新");lastDraftMs=ms;}
}
async function resumeStudy(){
  const draft=readStudyDraft(),generation=studyGeneration;
  if(!draft)return renderHome();
  if(!wordPacksLoaded)await ensureWordPacks();
  if(switching||studyClock||generation!==studyGeneration||draft.day!==todayKey())return;
  const words=new Map(WORDS.map(w=>[w.id,w]));
  const list=draft.ids.map(id=>words.get(id));
  if(list.some(w=>!w)){
    if(!wordPacksLoaded)return toast("词库加载失败，请联网后重试");
    clearStudyDraft();renderHome();return toast("练习中的词条已移除，请重新开始");
  }
  openStudy(list,draft);
}
function openStudy(list,draft=null){
  if(!draft)record(supabaseClient,"study_started");
  studyGeneration++;
  studyDay=todayKey();lastDraftMs=-1;studyPaused=false;
  studyClock=createStudyClock(draft?.ms||0);
  extraPractice=draft?.extra===true;
  sessionWords=list.length?[...list]:[...WORDS];
  sessionIndex=draft?.index||0;currentWordMode=draft?.mode||0;
  $("#switch-mode").disabled=false;
  $("#study-modal").classList.add("open");
  $("#study-modal").setAttribute("aria-hidden","false");
  missedOnCard=draft?.missed===true;
  showStudyCard(true);
  trackFocus();
}
function showStudyCard(restoring=false){
  if(sessionIndex>=sessionWords.length){completeStudy();return;}
  if(!restoring&&currentWordMode===0)missedOnCard=false;
  answerAttempts=0;answerPending=false;answerCommitted=false;
  checkpoint(true);
  studyMode=studyOrder()[currentWordMode]||"recognition";
  const w=sessionWords[sessionIndex];
  $("#session-count").textContent=`${sessionIndex+1} / ${sessionWords.length}`;
  const wordProgress=currentWordMode/3;
  $("#session-progress").style.width=((sessionIndex+wordProgress)/Math.max(1,sessionWords.length)*100)+"%";
  $("#card-category").textContent=escapeHtml((CATEGORY[w.category]||"未分类").toUpperCase());
  $("#card-difficulty").textContent=difficultyText(w);
  $("#card-sound").dataset.speak=w.word;
  $("#card-sound").style.display=studyMode==="typing"?"none":"";
  const isTyping=studyMode==="typing"||studyMode==="listening";
  const isRecognizing=studyMode==="recognition";
  $("#card-answer").classList.add("hidden");
  $("#reveal-answer").classList.toggle("hidden",!isRecognizing);
  $("#type-answer-wrap").classList.toggle("hidden",!isTyping);
  $("#study-actions").classList.toggle("hidden",!isRecognizing);
  $("#card-prompt").textContent=studyMode==="typing"?w.meaning:(studyMode==="listening"?"听发音，写出英文单词":w.word);
  $("#card-phonetic").textContent=studyMode==="typing"?"看意思拼单词 · 写出对应的英文单词":(studyMode==="listening"?"听发音拼词 · 点击右上角喇叭可重播":w.phonetic);
  $("#card-meaning").textContent=w.meaning;$("#card-example").textContent=w.example;
  const hasExtras=!!(w.synonyms||w.collocations);
  $("#card-extra").classList.toggle("hidden",!hasExtras);
  $("#card-synonyms").textContent=w.synonyms||"—";
  $("#card-collocations").textContent=w.collocations||"—";
  $("#study-mode-label").textContent=`${currentWordMode+1}/3 · ${STUDY_MODE_NAMES[studyMode]}`;
  $("#switch-mode").disabled=true;
  $("#switch-mode").textContent=`本词进度 ${currentWordMode+1}/3 · ${STUDY_MODE_NAMES[studyMode]}`;
  $("#type-answer").value="";$("#answer-feedback").textContent="";$("#answer-feedback").className="answer-feedback";
  $("#study-complete").classList.add("hidden");$("#flashcard").classList.remove("hidden");
  if(isRecognizing)$("#study-actions").classList.remove("hidden");
  // 每出现一个新词自动播放；听音拼词阶段也自动播放，看意思拼词阶段不提前泄露答案。
  if(studyMode==="recognition"||studyMode==="listening"){
   setTimeout(()=>{if($("#study-modal").classList.contains("open")&&sessionWords[sessionIndex]===w)autoSpeakWord(w.word);},320);
  }
}
function completeStudy(){
 if(!studyClock||studyPaused)return;
 if(studyDay!==todayKey()){closeStudy();return;}
 studyPaused=true;studyClock.active(false);
 const duration=Math.floor(studyClock.read());
 const locked=duration<minimumMs;
 if(!locked){
  record(supabaseClient,"study_completed");
  clearStudyDraft();
  data.sessions[randomId()]={day:todayKey(),ms:duration};
  saveData();
 }
 $("#switch-mode").disabled=true;
 $("#session-timer").textContent=`本次有效学习 ${timerText(duration)}`;
 $("#flashcard").classList.add("hidden");$("#study-actions").classList.add("hidden");
 $("#study-complete").classList.remove("hidden");$("#session-progress").style.width="100%";$("#session-count").textContent=`${sessionWords.length} / ${sessionWords.length}`;
 const quiz=data.quizzes?.[todayKey()];
 const unlocked=quizReady()&&dailyPool().length===15;
 const quizBtn=$("#study-quiz");
 const finish=$("#finish-study");
 const left=Math.max(0,minimumMs-duration);
 if(finish)finish.dataset.mode="new";
 if(quiz||unlocked){
  if(quizBtn)quizBtn.classList.remove("hidden");
  if(finish)finish.textContent="继续练习";
  $("#complete-copy").textContent=`本次有效学习 ${Math.floor(duration/60000)} 分钟 · 今日新词 ${(data.daily[todayKey()]||[]).length}/${currentGoal()} · 三模式已完成 · 小测已解锁`;
 }else{
  if(quizBtn)quizBtn.classList.add("hidden");
  const needWords=Math.max(0,currentGoal()-(data.daily[todayKey()]||[]).length);
  if(locked){
   if(finish){finish.textContent=`继续练习（还差 ${Math.ceil(left/60000)} 分钟）`;finish.dataset.mode="continue";}
   $("#complete-copy").textContent=`本组词练完了。有效学习 ${timerText(duration)}，计时还差 ${timerText(left)}，小测还需完成今日词量并备齐 15 个不同的词。`;
  }else{
   if(finish){finish.textContent="继续背新词";finish.dataset.mode="new";}
   $("#complete-copy").textContent=`本次有效学习 ${Math.floor(duration/60000)} 分钟。${needWords?`还差 ${needWords} 个新词`:"还需更多今日词汇"}才能组成 15 题小测。`;
  }
 }
 renderAll();
}
function continuePractice(){
 if(!studyClock)return;
 studyPaused=false;studyClock.interact();
 extraPractice=true;sessionIndex=0;currentWordMode=0;
 $("#study-complete").classList.add("hidden");$("#flashcard").classList.remove("hidden");$("#study-actions").classList.remove("hidden");
 showStudyCard();trackFocus();
}
function closeStudy(){if(studyClock){clearStudyDraft();toast("已结束本次练习，单词进度已保存");studyClock=null;} studyGeneration++;$("#study-modal").classList.remove("open");$("#study-modal").setAttribute("aria-hidden","true");renderAll();}
function canAnswerCard(){
  if(!studyClock||studyPaused||sessionIndex>=sessionWords.length)return false;
  if(studyDay!==todayKey()){closeStudy();return false;}
  return true;
}
function passCurrentMode(){
  if(answerCommitted||!canAnswerCard())return;
  answerCommitted=true;
  const generation=studyGeneration;
  const w=sessionWords[sessionIndex];
  if(studyMode==='recognition')window.leaveWord?.(true)
  const complete=markModePass(w,studyMode);
  if(complete)window.studyHit?.(w.word);
  advanceWord=complete;checkpoint(true);
  answerPending=true;
  if(complete){
    autoSpeakWord(w.word);
    $("#answer-feedback").textContent=missedOnCard?"本次练习已完成，稍后再复习这个词。":"三模式通过，这个单词记住啦！";
    $("#answer-feedback").className="answer-feedback good";
    setTimeout(()=>{
      if(generation!==studyGeneration||!$("#study-modal").classList.contains("open"))return;
      sessionIndex++;currentWordMode=0;answerCommitted=false;answerPending=false;
      if(extraPractice&&studyClock?.read()>=minimumMs)completeStudy();else showStudyCard();
    },700);
  }else{
    $("#answer-feedback").textContent=`第 ${currentWordMode+1}/3 关通过，进入「${STUDY_MODE_NAMES[studyOrder()[currentWordMode+1]]}」`;
    $("#answer-feedback").className="answer-feedback good";
    setTimeout(()=>{
      if(generation!==studyGeneration||!$("#study-modal").classList.contains("open"))return;
      currentWordMode++;answerCommitted=false;answerPending=false;showStudyCard();
    },600);
  }
}

function reveal(){$("#card-answer").classList.remove("hidden");$("#reveal-answer").classList.add("hidden");}
const VOICE_STORAGE="vocab-ielts-voice";
const VOICE_PRIORITY=["Samantha","Daniel","Kate","Serena","Karen","Moira","Alex","Ava","Tom","Fiona","Tessa","Rishi","Veena","Google UK English Female","Google UK English Male","Google US English"];
function englishVoices(){try{return speechSynthesis.getVoices().filter(v=>/^en(?:$|[-_])/i.test(v.lang));}catch{return[];}}
function localEnglishVoices(){return englishVoices().filter(v=>v.localService);}
function bestEnglishVoice(){
  const all=englishVoices();
  if(!all.length)return null;
  const locals=localEnglishVoices();
  const pool=locals.length?locals:all; // 优先系统本地音色，避免在线音色在无网络时静默失败
  let saved=null;try{saved=localStorage.getItem(VOICE_STORAGE);}catch{}
  if(saved){const match=pool.find(v=>v.voiceURI===saved||v.name===saved);if(match)return match;}
  for(const name of VOICE_PRIORITY){const match=pool.find(v=>v.name===name);if(match)return match;}
  return pool.find(v=>/en[-_]GB/i.test(v.lang))||pool.find(v=>/en[-_]US/i.test(v.lang))||pool[0];
}
function isIOSSpeech(){
 const ua=navigator.userAgent||"";
 return /iP(hone|ad|od)/.test(ua)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
}
function resetSpeechQueue(){document.body.classList.remove('speaking-now');
 try{
  // iOS Safari 在无内容播放时 cancel 可能吞掉紧接着的 speak；只在确有队列时清空。
  if(speechSynthesis.speaking||speechSynthesis.pending) speechSynthesis.cancel();
 }catch{/* 忽略 */}
}
function primeSpeech(){
 try{
  speechSynthesis.getVoices();
  if(speechSynthesis.paused) speechSynthesis.resume();
 }catch{/* 忽略 */}
}
let currentPlaybackAudio=null;
function createAudioElement(src,type="audio/mp4"){
 const audio=document.createElement("audio");
 audio.preload="metadata";
 audio.playsInline=true;
 audio.setAttribute("playsinline","");
 audio.setAttribute("webkit-playsinline","");
 audio.setAttribute("controlsList","nodownload");
 if(src){
  const source=document.createElement("source");
  source.src=src;source.type=type;
  audio.append(source);
 }
 return audio;
}
async function playAudioElement(audio){
 if(!audio)throw new Error("audio-missing");
 if(currentPlaybackAudio&&currentPlaybackAudio!==audio){try{currentPlaybackAudio.pause();}catch{/* 忽略 */}}
 currentPlaybackAudio=audio;
 try{
  if(audio.readyState===0)audio.load();
  try{audio.currentTime=0;}catch{/* 忽略 */}
  await audio.play();
  return true;
 }catch(error){
  if(currentPlaybackAudio===audio)currentPlaybackAudio=null;
  throw error;
 }
}
function stopAudioElement(audio=currentPlaybackAudio){
 const target=audio||currentPlaybackAudio;
 if(target){try{target.pause();target.currentTime=0;}catch{/* 忽略 */}}
 if(currentPlaybackAudio===target)currentPlaybackAudio=null;
}
function reportSpeechError(event){
  const code=event?.error;
  if(code==="canceled"||code==="interrupted")return;
  diagPush("speech",code||"unknown");
  if(code==="not-allowed")toast("朗读被浏览器拦截：请再点一次，或用系统浏览器打开");
  else toast("朗读未能播放，请重试或在雅思单词库切换本地英语音色");
}
function speak(word){
  if(!speakText(word,.92,undefined,reportSpeechError)){
    toast("当前浏览器暂不支持语音播放");
  }
}
function makeUtterance(text,rate){
  const u=new SpeechSynthesisUtterance(text);
  const voice=bestEnglishVoice();
  if(voice){u.voice=voice;u.lang=voice.lang;}else{u.lang="en-GB";}
  u.rate=rate;u.pitch=1;
  return u;
}
function splitSpeech(text,maxLen=240){
  const sentences=String(text||"").replace(/\s+/g," ").match(/[^.!?]+[.!?]*/g)||[];
  const chunks=[];let cur="";
  for(const sent of sentences){
    if((cur+sent).length>maxLen&&cur){chunks.push(cur);cur=sent;}
    else cur+=sent;
  }
  if(cur.trim())chunks.push(cur);
  return chunks.filter(s=>s.trim());
}
let speechGen=0;
function speakText(text,rate=.92,onend,onerror){
  if(!("speechSynthesis"in window))return false;
  const gen=++speechGen;
  resetSpeechQueue();
  try{
    const u=makeUtterance(text,rate);
    u.onstart=()=>{if(gen===speechGen)document.body.classList.add('speaking-now')};
    u.onend=()=>{if(gen===speechGen){document.body.classList.remove('speaking-now');onend?.()}};
    u.onerror=event=>{if(gen===speechGen){document.body.classList.remove('speaking-now');onerror?.(event)}};
    speechSynthesis.speak(u);
    try{if(speechSynthesis.paused)speechSynthesis.resume();}catch{/* 忽略 */}
  }catch(error){onerror?.(error);}
  return true;
}
function speakLong(text,rate=.95,onprogress,onend,onerror){
  if(!("speechSynthesis"in window))return false;
  const gen=++speechGen;
  resetSpeechQueue();
  // iOS Safari 对“在 onend 里继续 speak”不稳定，长文改为单段朗读。
  const chunks=isIOSSpeech()?[String(text||"").replace(/\s+/g," ").trim()].filter(Boolean):splitSpeech(text);
  if(!chunks.length){onend&&onend();return true;}
  let i=0;
  const next=()=>{
    if(gen!==speechGen)return;
    if(i>=chunks.length){onend&&onend();return;}
    const u=makeUtterance(chunks[i],rate);
    u.onstart=()=>{onprogress&&onprogress(i+1,chunks.length);};
    u.onerror=(e)=>{if(gen!==speechGen)return;onerror&&onerror(e);};
    u.onend=()=>{if(gen!==speechGen)return;i++;next();};
    try{speechSynthesis.speak(u);}catch(error){onerror?.(error);}
  };
  next();
  return true;
}
function populateVoiceSelect(){
  const select=document.querySelector("#voice-select");if(!select)return;
  const voices=englishVoices();
  select.replaceChildren();
  if(!voices.length){select.add(new Option("浏览器默认音色",""));return;}
  voices.sort((a,b)=>(b.localService?1:0)-(a.localService?1:0)||a.lang.localeCompare(b.lang)||a.name.localeCompare(b.name));
  for(const v of voices)select.add(new Option(v.name+" ("+v.lang+(v.localService?"":" · 在线")+")",v.voiceURI));
  const current=bestEnglishVoice();
  if(current)select.value=current.voiceURI;
  select.onchange=()=>{try{localStorage.setItem(VOICE_STORAGE,select.value);}catch{}speak("Hello, this is a sample sentence.");};
}
function toggleFavorite(id){const w=WORDS.find(x=>x.id===id);updateWord(id,{saved:!wordState(w).saved});toast(wordState(w).saved?"已加入收藏":"已取消收藏");}
function openWordEditor(word=null){
  editingWordId=word?.id||null;
  $("#word-editor-title").textContent=word?"编辑我的单词":"添加到我的词本";
  $("#edit-word").value=word?.word||"";$("#edit-meaning").value=word?.meaning||"";
  $("#edit-phonetic").value=word?.phonetic||"";$("#edit-type").value=word?.type||"noun";
  $("#edit-category").value=word?.category||"society";$("#edit-difficulty").value=word?.difficulty||"intermediate";$("#edit-example").value=word?.example||"";
  $("#word-editor-hint").textContent=word?"修改后会保留这条单词的学习记录。":"单词会保存到本机词库，并参与复习计划。";
  $("#word-editor-modal").classList.add("open");$("#word-editor-modal").setAttribute("aria-hidden","false");
  setTimeout(()=>$("#edit-word").focus(),80);
}
function closeWordEditor(){$("#word-editor-modal").classList.remove("open");$("#word-editor-modal").setAttribute("aria-hidden","true");editingWordId=null;}
function slugWord(word){return word.toLowerCase().trim().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")||"word";}
function saveCustomWord(){
  const word=$("#edit-word").value.trim(),meaning=$("#edit-meaning").value.trim();
  if(!word||!meaning){toast("请填写英文单词和中文释义");return;}
  const existing=WORDS.find(w=>w.word.toLowerCase()===word.toLowerCase()&&w.id!==editingWordId);
  if(existing){toast("这个单词已经在词库中");return;}
  let id=editingWordId||`custom-${slugWord(word)}`;
  if(!editingWordId){let suffix=2;while(WORDS.some(w=>w.id===id)){id=`custom-${slugWord(word)}-${suffix++}`;}}
  const wasEditing=!!editingWordId;
  if(data.deletedCustomWords)delete data.deletedCustomWords[id];
  const item={id,word,meaning,phonetic:$("#edit-phonetic").value.trim(),type:$("#edit-type").value,category:$("#edit-category").value,difficulty:$("#edit-difficulty").value,example:$("#edit-example").value.trim(),updatedAt:new Date().toISOString(),custom:true};
  if(editingWordId){
    data.customWords=(data.customWords||[]).map(w=>w.id===editingWordId?item:w);
  }else{
    data.customWords=[...(data.customWords||[]),item];
  }
  WORDS=[...BUILTIN_WORDS,...data.customWords];
  saveData();closeWordEditor();renderAll();setView("library");toast(wasEditing?"单词已更新":"已添加到我的词本");
}
function deleteCustomWord(id){
  const word=WORDS.find(w=>w.id===id);if(!word||!word.custom)return;
  if(!confirm(`确定从我的词本删除“${word.word}”吗？`))return;
  data.customWords=(data.customWords||[]).filter(w=>w.id!==id);
  data.deletedCustomWords={...(data.deletedCustomWords||{}),[id]:new Date().toISOString()};
  delete data.words[id];data.history=(data.history||[]).filter(x=>x!==id);
  for(const day of Object.keys(data.daily||{}))data.daily[day]=(data.daily[day]||[]).filter(x=>x!==id);
  WORDS=[...BUILTIN_WORDS,...data.customWords];saveData();renderAll();toast("单词已删除");
}
function csvCell(value){const s=String(value??"");return /[",\n\r]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;}
function exportWordsCSV(){
  const header=["word","meaning","phonetic","type","category","difficulty","example","synonyms","collocations"];
  const rows=WORDS.map(w=>header.map(k=>csvCell(w[k])).join(","));
  downloadBlob("\uFEFF"+[header.join(","),...rows].join("\r\n"),"vocab-ielts-words.csv","text/csv;charset=utf-8");
  toast("词库 CSV 已导出");
}
function downloadBlob(content,name,type){
  const blob=new Blob([content],{type}),url=URL.createObjectURL(blob),a=document.createElement("a");
  a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url);
}
function parseCSV(text){
  const rows=[];let row=[],cell="",quoted=false;
  for(let i=0;i<text.length;i++){
    const c=text[i],n=text[i+1];
    if(quoted){if(c==='"'&&n==='"'){cell+='"';i++;}else if(c==='"')quoted=false;else cell+=c;}
    else if(c==='"')quoted=true;
    else if(c===","){row.push(cell);cell="";}
    else if(c==="\n"){row.push(cell);rows.push(row);row=[];cell="";}
    else if(c!=="\r")cell+=c;
  }
  if(cell.length||row.length){row.push(cell);rows.push(row);}
  return rows.filter(r=>r.some(v=>v.trim()));
}
async function importWordsCSV(file){
  if(file.size>5*1024*1024){toast("CSV 文件不能超过 5 MB");return;}
  const text=await file.text(),rows=parseCSV(text.replace(/^\uFEFF/,""));
  if(rows.length>10001){toast("单次最多导入 10,000 行");return;}
  if(rows.length<2){toast("CSV 文件没有可导入的单词");return;}
  const headers=rows[0].map(x=>x.trim().toLowerCase());
  const col=(names)=>headers.findIndex(h=>names.includes(h));
  const indexes={word:col(["word","英文","单词"]),meaning:col(["meaning","中文","释义"]),phonetic:col(["phonetic","音标"]),type:col(["type","pos","词性"]),category:col(["category","主题"]),difficulty:col(["difficulty","难度"]),example:col(["example","例句"]),synonyms:col(["synonyms","同义词","同义表达"]),collocations:col(["collocations","搭配","常见搭配"])};
  if(indexes.word<0||indexes.meaning<0){toast("CSV 至少需要 word 和 meaning 两列");return;}
  const catMap={"环境":"environment","教育":"education","社会":"society","科技":"technology","健康":"health","经济":"economy","高中":"school","高中词汇":"school","school":"school","高中核心":"school_core","高中认知":"school_cog","高中基础":"school_basic","school_core":"school_core","school_cog":"school_cog","school_basic":"school_basic","雅思基础":"ielts_basic","雅思核心":"ielts_core","雅思进阶":"ielts_advanced","ielts_basic":"ielts_basic","ielts_core":"ielts_core","ielts_advanced":"ielts_advanced"};
  let added=0,updated=0,skipped=0;
  for(const row of rows.slice(1)){
    const get=k=>indexes[k]>=0?(row[indexes[k]]||"").trim():"";
    const word=get("word"),meaning=get("meaning");if(!word||!meaning){skipped++;continue;}
    const existing=WORDS.find(w=>w.word.toLowerCase()===word.toLowerCase());
    if(existing&&!existing.custom){skipped++;continue;}
    let id=existing?.id||`custom-${slugWord(word)}`;
    if(!existing){let suffix=2;while(WORDS.some(w=>w.id===id)||(data.customWords||[]).some(w=>w.id===id)){id=`custom-${slugWord(word)}-${suffix++}`;}}
    const catRaw=get("category"),category=CATEGORY[catRaw]?catRaw:(catMap[catRaw]||({"环境与生态":"environment","教育与学习":"education","社会与城市":"society","科技与创新":"technology","健康与生活":"health","经济与消费":"economy"}[catRaw])||(["environment","education","society","technology","health","economy","school","school_core","school_cog","school_basic","ielts_basic","ielts_core","ielts_advanced"].includes(catRaw)?catRaw:"society"));
    const rawDifficulty=get("difficulty"),difficulty=({"入门":"beginner","基础":"beginner","进阶":"intermediate","高阶":"advanced"}[rawDifficulty]||(["beginner","intermediate","advanced"].includes(rawDifficulty)?rawDifficulty:"intermediate"));
    const item={id,word,meaning,phonetic:get("phonetic"),type:get("type")||"noun",category,difficulty,example:get("example"),synonyms:get("synonyms"),collocations:get("collocations"),updatedAt:new Date().toISOString(),custom:true};
    if(data.deletedCustomWords)delete data.deletedCustomWords[id];
    if(existing){data.customWords=(data.customWords||[]).map(w=>w.id===id?item:w);updated++;}
    else{data.customWords=[...(data.customWords||[]),item];added++;}
  }
  WORDS=[...BUILTIN_WORDS,...data.customWords];saveData();renderAll();setView("library");
  toast(`导入完成：新增 ${added} 个，更新 ${updated} 个，跳过 ${skipped} 个`);
}
function backupData(){
  const backup={app:"Vocab IELTS",version:4,exportedAt:new Date().toISOString(),data};
  downloadBlob(JSON.stringify(backup,null,2),"vocab-ielts-backup.json","application/json");
  toast("学习数据备份已导出");
}
async function restoreDataFile(file){
  try{
    const parsed=JSON.parse(await file.text()),incoming=parsed?.data??parsed;
    if(switching||dataLoadCorrupt)return;
    if(!incoming?.words||typeof incoming.words!=="object"||Array.isArray(incoming.words)){
      toast("备份文件格式不正确");return;
    }
    if(!confirm("恢复备份会合并词本和学习记录，是否继续？"))return;
    const restored=mergeCloudData(data,incoming);
    restored.updatedAt=new Date().toISOString();
    localStorage.setItem(STORAGE_KEY,JSON.stringify(restored));
    localRevision++;data=restored;
    WORDS=[...BUILTIN_WORDS,...data.customWords];
    scheduleCloudSync();renderAll();toast("备份已恢复");
  }catch(e){toast("恢复失败，请检查备份文件及本机存储空间");}
}

function showWordDetail(id){const w=WORDS.find(x=>x.id===id);if(w)openStudy([w]);}
function showLaunchWordmark(){
  if(location.hash || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  try {
    if(sessionStorage.getItem('vocab-launch-seen')) return;
    sessionStorage.setItem('vocab-launch-seen','1');
  } catch { return; }
  const splash=document.createElement('div');
  splash.className='launch-wordmark';
  splash.setAttribute('aria-hidden','true');
  const logo=document.createElement('span');
  const light=document.createElement('b');
  light.textContent='IELTS';
  logo.append('Vocab ',light,'.');
  splash.append(logo);
  document.body.append(splash);
  const dismiss=()=>{
    splash.remove();
    window.removeEventListener('pointerdown',dismiss,true);
    window.removeEventListener('keydown',dismiss,true);
  };
  window.addEventListener('pointerdown',dismiss,true);
  window.addEventListener('keydown',dismiss,true);
  setTimeout(dismiss,450);
}
function toggleTheme(){document.body.classList.toggle("dark");try{localStorage.setItem("vocab-ielts-theme",document.body.classList.contains("dark")?"dark":"light");}catch{}}
function openAccount(){pushSettings?.refresh();$("#account-modal").classList.add("open");$("#account-modal").setAttribute("aria-hidden","false");if(supabaseClient||!hasCloudConfig())refreshAccountUI();else startCloud();}
function closeAccount(){$("#account-modal").classList.remove("open");$("#account-modal").setAttribute("aria-hidden","true");if(currentUser){pushPromptAttempts=0;schedulePushPrompt(700);}}
function setSyncStatus(msg,kind="muted"){const el=$("#sync-status");el.textContent=msg;el.className=`sync-status ${kind}`;$("#account-status").textContent=msg;}
const profileOf=()=>normalizeProfile(data.profile);
function renderProfileHeader(){
 const p=profileOf();
 const label=$("#account-label");
 if(label)label.textContent=currentUser?displayName(p,currentUser.email):"登录 / 同步";
 const dot=$("#account-dot");
 if(dot)dot.classList.toggle("online",!!currentUser);
 const top=$("#top-avatar");
 if(top){
  if(currentUser)paintAvatar(top,p,displayName(p,currentUser.email));
  else{top.replaceChildren();top.textContent="V";top.style.background="";}
 }
}
function renderAccountProfile(){
 const signed=!!currentUser;
 const wrap=$("#account-profile");
 if(wrap)wrap.classList.toggle("hidden",!signed);
 if(!signed)return;
 const p=profileOf();
 paintAvatar($("#account-profile-avatar"),p,displayName(p,currentUser.email));
 const name=$("#account-name");
 if(name)name.value=p.name||"";
 const hint=$("#account-profile-hint");
 if(hint)hint.textContent=p.name?(p.avatarType==="photo"?"已设置头像照片":"已选择预设头像"):"还没有昵称，起一个名字吧";
}
function saveAccountProfile(){
 if(!currentUser){toast("请先登录");return;}
 const input=$("#account-name");
 const name=(input?.value||"").trim().slice(0,20);
 if(!name){toast("请输入昵称（最多 20 个字符）");return;}
 data.profile={...profileOf(),name,updatedAt:new Date().toISOString()};
 saveData();
 renderProfileHeader();renderAccountProfile();
 toast("昵称已保存");
}
let avatarDraft=null;
function renderAvatarPicker(){
 const preview=$("#avatar-preview");
 const base=profileOf();
 const draft=avatarDraft||{avatarType:base.avatarType,avatarIndex:base.avatarIndex,photo:base.photo};
 paintAvatar(preview,{...base,...draft},displayName(base,currentUser?.email));
 const presets=$("#avatar-presets");
 if(!presets)return;
 presets.replaceChildren();
 AVATAR_PRESETS.forEach((preset,i)=>{
  const b=document.createElement("button");
  b.type="button";
  b.className="avatar-preset"+(draft.avatarType==="initial"&&draft.avatarIndex===i?" selected":"");
  b.style.background=preset.bg;
  b.textContent=initialsOf(base.name||displayName(base,currentUser?.email));
  b.onclick=()=>{avatarDraft={avatarType:"initial",avatarIndex:i,photo:""};renderAvatarPicker();};
  presets.append(b);
 });
}
function openAvatarPicker(){
 if(!currentUser){toast("登录后才能编辑头像");return;}
 avatarDraft=null;renderAvatarPicker();
 $("#avatar-modal").classList.add("open");$("#avatar-modal").setAttribute("aria-hidden","false");
}
function closeAvatarPicker(){
 $("#avatar-modal").classList.remove("open");$("#avatar-modal").setAttribute("aria-hidden","true");
}
async function handleAvatarUpload(file){
 try{
  const photo=await fileToAvatar(file);
  const base=profileOf();
  avatarDraft={avatarType:"photo",avatarIndex:avatarDraft?.avatarIndex??base.avatarIndex,photo};
  renderAvatarPicker();
  toast("照片已就绪，点「保存头像」生效");
 }catch(error){toast(error.message||"图片处理失败");}
}
function saveAvatar(){
 if(!currentUser||!avatarDraft){toast("请先选择头像");return;}
 data.profile={...profileOf(),...avatarDraft,updatedAt:new Date().toISOString()};
 saveData();
 closeAvatarPicker();
 renderProfileHeader();renderAccountProfile();
 toast("头像已更新");
}
function maybePromptProfile(){
 if(!currentUser||recoveryMode)return;
 if(profileOf().name)return;
 const modal=$("#account-modal");
 if(modal&&!modal.classList.contains("open"))openAccount();
 toast("给自己的账户起个名字吧");
 setTimeout(()=>{
  const input=$("#account-name");
  if(!input||input.value)return;
  input.focus();
  input.classList.add("highlight");
  setTimeout(()=>input.classList.remove("highlight"),1800);
 },600);
}
import {legacyKey,claimKey,eligible,progressOnly,commitRecovery} from './legacy-recovery.js';
import {undoLocalMerge,describeMergeBackup,readMergeBackup,commitWithBackup} from './recovery-backup.js';
function showLegacy(){
 const panel=$("#legacy-panel");
 panel.classList.add("hidden");
 try{if(!recoveryMode&&!switching&&!dataLoadCorrupt&&eligible(localStorage))panel.classList.remove("hidden");}catch{}
}

function mergeTarget(){
 return {id:currentUser?.id||"guest",label:currentUser?.email||currentUser?.id||"本机游客"};
}
function showMergeBackup(){
 const panel=$("#pre-merge-panel");
 if(!panel)return;
 const rec=readMergeBackup(localStorage,STORAGE_KEY);
 panel.classList.toggle("hidden",!rec);
 if(!rec)return;
 const note=$("#pre-merge-note");
 if(note)note.textContent=`已保存合并前备份：${describeMergeBackup(rec)}`;
}
async function restorePreMerge(){
 const key=STORAGE_KEY,id=currentUser?.id,target=id||"guest",epoch=accountEpoch,rev=localRevision;
 const rec=readMergeBackup(localStorage,key);
 if(!rec)return toast("没有可恢复的合并前备份");
 const safe=()=>!switching&&!deletingCloud&&!recoveryMode&&!editingExam()&&!studyClock&&!dataLoadCorrupt&&
   key===STORAGE_KEY&&epoch===accountEpoch&&rev===localRevision&&id===currentUser?.id&&rec.targetId===target;
 if(!safe())return toast("请结束学习并核对账号后再试");
 if(!confirm(`撤销本机合并（${describeMergeBackup(rec)}）？若合并后已有新进度，将停止撤销。云端记录不会回滚，自动同步将暂停。`))return;
 try{
   const restore=()=>withAccountLock(id,()=>{
     if(!safe())throw Error("账号或进度已变更，请刷新后再试");
     const released=undoLocalMerge(localStorage,key,rec,target,claimKey);
     clearTimeout(syncTimer);
     switching=true;
     toast(released?"已撤销，可切换账号后重新认领旧记录":"本机已恢复，云端记录未更改");
     setTimeout(()=>location.reload(),600);
   });
   if(navigator.locks?.request)await navigator.locks.request(claimKey,restore);
   else await restore();
 }catch(error){toast(error.name==="Error"?error.message:"无法安全恢复，请检查存储空间并导出备份");}
}
async function recoverLegacy(){
 const id=currentUser?.id,epoch=accountEpoch,key=STORAGE_KEY,rev=localRevision;
 const safe=()=>!switching&&!recoveryMode&&!deletingCloud&&!editingExam()&&!studyClock&&!dataLoadCorrupt&&
    epoch===accountEpoch&&id===currentUser?.id&&key===storageKey(id)&&key===STORAGE_KEY&&rev===localRevision;
 const status=$("#legacy-status");
 if(!safe()){status.textContent="请结束学习并等待账号切换完成后再试";return;}
 const target=id?"账号 "+(currentUser.email||id)+"（恢复后暂停自动同步，核对后点击同步上传）":"本机游客（其他使用者也能查看。若要同步完整记录，请先取消并登录目标账号）";
 if(!confirm("旧版共用存储无法识别账号。请确认此设备的旧记录全部属于你。将合并到"+target+"，仅可认领一次。多人混用请取消。是否检查旧记录？"))return;
 try{
   const raw=localStorage.getItem(legacyKey),before=localStorage.getItem(key);
   const progress=progressOnly(raw);
   if(!confirm("将恢复到"+target+"。包含词汇、学习记录、测评与计划、四级进度、作答、批注、模考成绩及 AI 历史（如有）。不导入账号资料或未交卷的四级草稿。保留旧原件，按现有同步规则合并，冲突时可能只保留一份。确认恢复？"))return;
   const migrate=()=>withAccountLock(id,()=>{
     if(!safe())throw Error("stale");
     const local=before?mergeCloudData(data,JSON.parse(before)):data;
     const combined=mergeCloudData(local,progress);
     const next={...local,updatedAt:new Date().toISOString()};
     for(const k of Object.keys(progress))next[k]=combined[k];
     if(progress.lastStudy&&progress.lastStudy>(local.lastStudy||"")){
       next.lastStudy=progress.lastStudy;next.streak=progress.streak;
     }
     const targetInfo=mergeTarget();
     if(!eligible(localStorage)||localStorage.getItem(legacyKey)!==raw||localStorage.getItem(key)!==before)throw Error("stale");
     const claim="local:"+crypto.randomUUID();
     const policy=syncPolicy();
     if(id)setSyncPolicy("paused");
     try{
       commitWithBackup(localStorage,key,{
         kind:"legacy",before:before||"",after:JSON.stringify(next),claim,targetId:targetInfo.id,targetLabel:targetInfo.label
       },()=>commitRecovery(localStorage,key,raw,before,next,claim));
     }catch(error){
       if(id){if(policy===null)localStorage.removeItem(key+":cloud");else setSyncPolicy(policy);}
       throw error;
     }
     localRevision++;data=next;WORDS=[...BUILTIN_WORDS,...data.customWords];
   });
   if(navigator.locks?.request)await navigator.locks.request(claimKey,migrate);
   else await migrate();
 }catch{status.textContent="未完成恢复。请核对账号、旧记录格式和存储空间，刷新后再试。";return;}
 if(epoch!==accountEpoch||switching)return;
 showLegacy();showMergeBackup();scheduleCloudSync();closeAccount();renderAll();toast(id?"旧记录已恢复至本机，核对账号后请点击同步":"旧记录已合并至本机，原件已保留；可撤销本机合并");
}
async function importGuest(full=false){
  const id=currentUser?.id;
  if(!id||switching||dataLoadCorrupt||recoveryMode)return;
  const epoch=accountEpoch,key=STORAGE_KEY,raw=localStorage.getItem(storageKey(null)),accountBefore=localStorage.getItem(key);
  let guest;
  try{
    guest=full?progressOnly(raw,true):guestProgress(raw);
  }catch{return toast("游客记录格式异常，未导入");}
  if(!guest)return toast(full?"没有可完整导入的游客记录":"没有可导入的游客学习记录");
  const target=currentUser.email||id;
  const scope=full
    ? "完整导入将合并：词汇、收藏、学习记录、小测、模考与成绩、精读批注、学习报告、纠错、四六级练习与错题、学习计划、AI 记录；不导入账号资料、偏好设置和未交卷草稿。"
    : "将合并：词汇、收藏、学习时长、小测和四六级词汇进度；不包含模考、批注、AI 记录或完整练习。";
  if(!confirm("请确认这些游客记录属于你。将把本机游客记录合并到 "+target+"。\n"+scope+
     "\n合并前会保存本机备份，在本机记录未变更时可撤销；游客原件保留。是否继续？"))return;
  try{
    await withAccountLock(id,async()=>{
      if(switching||currentUser?.id!==id||accountEpoch!==epoch||key!==STORAGE_KEY||localStorage.getItem(storageKey(null))!==raw||localStorage.getItem(key)!==accountBefore){
        const err=new Error("stale");err.stale=true;throw err;
      }
      const combined=mergeCloudData(data,guest);
      const next={...data,updatedAt:new Date().toISOString()};
      for(const field of Object.keys(guest))next[field]=combined[field];
      const after=JSON.stringify(next);
      commitWithBackup(localStorage,key,{
        kind:full?"guest-full":"guest",before:accountBefore||"",after,targetId:id,targetLabel:target
      },()=>{
        const guestBackup=readMergeBackup(localStorage,storageKey(null));
        const seal=guestBackup?.claim&&localStorage.getItem(claimKey)===guestBackup.claim;
        if(seal)localStorage.setItem(claimKey,"claimed");
        try{localStorage.setItem(key,after);}
        catch(error){if(seal)localStorage.setItem(claimKey,guestBackup.claim);throw error;}
      });
      localRevision++;
      data=next;
      WORDS=[...BUILTIN_WORDS,...data.customWords];
    });
    scheduleCloudSync();renderAll();showMergeBackup();
    toast(full?"已合并完整游客记录，游客原件仍保留；可撤销本机合并":"已合并游客学习记录，游客原件仍保留；可撤销本机合并");
  }catch(err){toast(err?.stale?"账号或游客记录已变化，请重新确认":"导入失败，请检查记录格式和本机存储空间");}
}

function refreshAccountUI(){
  showLegacy();
  showMergeBackup();
  const importButton=$("#import-guest"),fullButton=$("#import-guest-full");
  if(importButton)importButton.hidden=true;
  if(fullButton)fullButton.hidden=true;
  try{
    const raw=localStorage.getItem(storageKey(null));
    if(currentUser&&!recoveryMode){
      if(importButton&&guestProgress(raw))importButton.hidden=false;
      if(fullButton&&progressOnly(raw,true))fullButton.hidden=false;
    }
  }catch{}
  const configured=!!supabaseClient;
  $("#account-config-note").classList.toggle("hidden",configured);
  $("#account-auth-fields").classList.toggle("hidden",!configured||!!currentUser);
  $("#account-signed-in").classList.toggle("hidden",!currentUser);
  $("#account-email-label").textContent=currentUser?.email||"";
  $("#account-login").disabled=!configured;$("#account-signup").disabled=!configured;
  if(!configured)setSyncStatus("本机模式 · 尚未配置云端服务","muted");
  else if(currentUser&&syncPolicy()==="paused")setSyncStatus("自动同步已暂停 · 点击同步可恢复","muted");
  else if(currentUser)setSyncStatus("已登录 · 云端同步已连接","good");
  else setSyncStatus("云端服务已配置 · 请登录","muted");
  const forgot=$("#forgot-password");
  if(forgot)forgot.classList.toggle("hidden",!configured||!!currentUser);
  const resend=$("#resend-verify");
  if(resend)resend.classList.toggle("hidden",!(configured&&!currentUser));
  const resendSigned=$("#resend-verify-signedin");
  if(resendSigned)resendSigned.classList.toggle("hidden",!(configured&&currentUser&&!currentUser.email_confirmed_at));
  const resetBox=$("#account-reset-password");
  if(resetBox)resetBox.classList.toggle("hidden",!recoveryMode);
  const ver=$("#app-version");
  if(ver)ver.textContent=`Vocab IELTS v${APP_VERSION}`;
  renderProfileHeader();renderAccountProfile();
  if(currentUser)schedulePushPrompt(1200);
}
function hasCloudConfig(){
  const cfg=window.VOCAB_SUPABASE_CONFIG||{};
  return !!(cfg.url&&cfg.anonKey);
}
function startCloud(){
  if(cloudInit)return cloudInit;
  if(!hasCloudConfig()){refreshAccountUI();return Promise.resolve();}
  setSyncStatus("正在连接云端…");
  cloudInit=initCloud().catch(error=>{
    console.error("Vocab IELTS cloud initialization failed",error);
    cloudInit=null;supabaseClient=null;refreshAccountUI();
    $("#account-config-note").classList.add("hidden");
    setSyncStatus("暂时无法连接云端，请联网后重试；仍可在本机学习","bad");
  });
  return cloudInit;
}
async function connectCloud(){
  const cfg=window.VOCAB_SUPABASE_CONFIG;
  if(!window.supabase){
    await new Promise((resolve,reject)=>{
      const script=document.createElement("script");
      const timeout=setTimeout(()=>fail(),10000);
      function fail(){clearTimeout(timeout);script.remove();reject(new Error("Cloud SDK could not load"));}
      script.src=new URL("./vendor/supabase-js-2.120.0.js",document.baseURI).href;
      script.async=true;
      script.onload=()=>{clearTimeout(timeout);window.supabase?resolve():fail();};
      script.onerror=fail;
      document.head.append(script);
    });
  }
  supabaseClient=window.supabase.createClient(cfg.url,cfg.anonKey);
  const {data:sessionData,error}=await supabaseClient.auth.getSession();
  if(error)throw error;
  return sessionData.session?.user||null;
}
let verifyingCode=false;
let authBusy=false;
function leaveAccount(event){
  if(switching)return;
  switching=true;
  accountEpoch++;
  clearTimeout(syncTimer);
  document.documentElement.hidden=true;
  try{
    if(event==="PASSWORD_RECOVERY")sessionStorage.setItem("vocab-recovery","1");
    if(event==="SIGNED_IN")sessionStorage.setItem("vocab-profile-prompt","1");
  }catch{}
  if(verifyingCode)return;
  if(event==="PASSWORD_RECOVERY")history.replaceState({},"",location.pathname);
  location.reload();
}
async function initCloud(){
  const user=supabaseClient?(await supabaseClient.auth.getSession()).data.session?.user:await connectCloud();
  if(user?.id!==currentUser?.id)return leaveAccount();
  currentUser=user||null;
  refreshAccountUI();
  const initialId=currentUser?.id;
  supabaseClient.auth.onAuthStateChange((_event,session)=>{
    const nextUser=session?.user||null;
    const changed=nextUser?.id!==currentUser?.id;
    if(changed)return leaveAccount(_event);
    currentUser=nextUser;
    if(_event==="PASSWORD_RECOVERY"){recoveryMode=true;openAccount();refreshAccountUI();toast("请设置新密码");return;}

  });
  trackVisits(supabaseClient,()=>currentUser);
  if(new URLSearchParams(location.search).get("activity")==="1"){
    const share=async()=>{
      if(!currentUser){openAccount();return;}
      try{await sendActivity(supabaseClient);toast("已生成运营汇总，可返回工作台查看");}
      catch{toast("请检查运营权限与统计服务配置");}
    };
    supabaseClient.auth.onAuthStateChange(event=>{if(event==="SIGNED_IN")setTimeout(share,0);});
    void share();
  }
  if(initialId)setTimeout(syncFromCloud,0);
}
function mergeCloudData(local,remote){
  remote=normalizeSavedData(remote);
  const merged={...local,words:{...local.words},daily:{...local.daily},history:[...(local.history||[])],
    deletedCustomWords:Object.fromEntries(Object.entries({...local.deletedCustomWords,...remote.deletedCustomWords}).map(([id])=>[id,[local.deletedCustomWords?.[id],remote.deletedCustomWords?.[id]].filter(Boolean).sort().pop()]))};
  for(const [id,r] of Object.entries(remote.words||{})){
    merged.words[id]=mergeWordRecord(merged.words[id],r);
  }
  for(const [day,ids] of Object.entries(remote.daily||{}))merged.daily[day]=[...new Set([...(merged.daily[day]||[]),...(ids||[])])];
  merged.customWords=mergeTimestampedItems(local.customWords||[],remote.customWords||[],merged.deletedCustomWords);
  merged.history=[...new Set([...(remote.history||[]),...(local.history||[])])].slice(0,10);
  if(!local.updatedAt||new Date(remote.updatedAt||0)>new Date(local.updatedAt||0)){
    merged.updatedAt=remote.updatedAt;
    merged.goal=remote.goal||merged.goal;
    merged.streak=Math.max(remote.streak||0,merged.streak||0);
    merged.lastStudy=remote.lastStudy||merged.lastStudy;
  }
  merged.studio=mergeStudio(local.studio,remote.studio);
  merged.sessions={...remote.sessions,...local.sessions};
  merged.quizzes=mergeQuizzes(local.quizzes,remote.quizzes);
  const localProfile=normalizeProfile(local.profile),remoteProfile=normalizeProfile(remote.profile);
  merged.profile=new Date(remoteProfile.updatedAt||0)>new Date(localProfile.updatedAt||0)?remoteProfile:localProfile;
  merged.aiGrades=[...new Map([...(remote.aiGrades||[]),...(local.aiGrades||[])].filter(x=>x&&Number.isFinite(Number(x.at))).map(x=>[x.at,x])).values()].sort((a,b)=>b.at-a.at).slice(0,40);
  const archiveMap=new Map();
  for(const item of [...(remote.examArchive||[]),...(local.examArchive||[])]){
   if(!item||!item.examId)continue;
   const prev=archiveMap.get(item.examId);
   if(!prev||String(item.completedAt||'')>String(prev.completedAt||''))archiveMap.set(item.examId,item);
  }
  merged.examArchive=[...archiveMap.values()].sort((a,b)=>String(b.completedAt||'').localeCompare(String(a.completedAt||''))).slice(0,600);
  const lc=normalizeCet4(local.cet4), rc=normalizeCet4(remote.cet4);
  const mergeByAt=(a,b)=>{const out={...(a||{})};for(const [id,item] of Object.entries(b||{})){if(!out[id]||Number(item?.at||0)>Number(out[id]?.at||0))out[id]=item;}return out;};
  merged.journey=mergeByAt(remote.journey,local.journey);
  merged.cet4={
   words:(()=>{const w={...(rc.words||{})};for(const [k,v] of Object.entries(lc.words||{}))w[k]=mergeCet4WordRecord(w[k],v);return w;})(),
   daily:(()=>{const d={...(rc.daily||{})};for(const [day,arr] of Object.entries(lc.daily||{}))d[day]=[...new Set([...(d[day]||[]),...(arr||[])])];return d;})(),
   practice:mergeByAt(rc.practice,lc.practice),
   writing:mergeByAt(rc.writing,lc.writing),
   translation:mergeByAt(rc.translation,lc.translation),
   mistakes:(()=>{const map=new Map();for(const item of [...(rc.mistakes||[]),...(lc.mistakes||[])]){if(!item?.id)continue;const prev=map.get(item.id);if(!prev||Number(item.at||0)>=Number(prev.at||0))map.set(item.id,item);}return [...map.values()].sort((a,b)=>Number(b.at||0)-Number(a.at||0)).slice(0,200);})(),
   plan:(()=>{const map=new Map();for(const item of [...(rc.plan||[]),...(lc.plan||[])]){if(!item?.id)continue;const prev=map.get(item.id);map.set(item.id,{...prev,...item,done:!!(prev?.done||item.done)});}return [...map.values()];})(),
   examDate:String(lc.examDate||rc.examDate||""),
   streak:Math.max(Number(rc.streak)||0,Number(lc.streak)||0),
   lastStudy:[String(rc.lastStudy||''),String(lc.lastStudy||'')].sort().pop(),
   exams:mergeCet4Exams(lc.exams,rc.exams),
   mockDraft:mergeCet4Draft(lc.mockDraft,rc.mockDraft,[...lc.exams,...rc.exams])
  };
  const lc6=normalizeCet6(local.cet6), rc6=normalizeCet6(remote.cet6);
  merged.cet6={
   words:(()=>{const w={...(rc6.words||{})};for(const [k,v] of Object.entries(lc6.words||{}))w[k]=mergeCet4WordRecord(w[k],v);return w;})(),
   daily:(()=>{const d={...(rc6.daily||{})};for(const [day,arr] of Object.entries(lc6.daily||{}))d[day]=[...new Set([...(d[day]||[]),...(arr||[])])];return d;})(),
   streak:Math.max(Number(rc6.streak)||0,Number(lc6.streak)||0),
   lastStudy:[String(rc6.lastStudy||''),String(lc6.lastStudy||'')].sort().pop()
  };
  merged.examEntries={...remote.examEntries};
  for(const [id,item] of Object.entries(local.examEntries||{})){if(!merged.examEntries[id]||item.updatedAt>=merged.examEntries[id].updatedAt)merged.examEntries[id]=item;}
  return merged;
}
function scheduleCloudSync(){
  clearTimeout(syncTimer);
  if(currentUser&&!switching)syncTimer=setTimeout(syncFromCloud,900);
}
function withAccountLock(id,work){
  if(!navigator.locks?.request)return work();
  return navigator.locks.request(storageKey(id)+":sync",work);
}
function syncPolicy(){
  try{return localStorage.getItem(STORAGE_KEY+":cloud");}catch{return "paused";}
}
function setSyncPolicy(value){
  localStorage.setItem(STORAGE_KEY+":cloud",value);
}
function manualSync(){
  if(!currentUser||switching||deletingCloud)return;
  if(syncPolicy()==="paused"){
    if(!confirm("恢复同步将合并本机与云端进度。旧版记录上传后不能重新认领，请核对当前账号。是否继续？"))return;
    try{
      const rec=readMergeBackup(localStorage,STORAGE_KEY);
      if(rec?.claim&&localStorage.getItem(claimKey)===rec.claim)localStorage.setItem(claimKey,"claimed");
      setSyncPolicy("create");
    }catch{toast("无法保存同步设置，请检查浏览器存储");return;}
  }
  return syncFromCloud();
}
let deferredSync=false;
function editingExam(){
  return ["practice","mock","cet4-practice"].includes(currentView)||
    (currentView==="cet4-mock"&&!!document.querySelector("#cet4-mock-shell"));
}
function syncFromCloud(){
  const client=supabaseClient,id=currentUser?.id,epoch=accountEpoch;
  const active=()=>!switching&&syncPolicy()!=="paused"&&epoch===accountEpoch&&currentUser?.id===id&&client===supabaseClient;
  if(!client||!id||dataLoadCorrupt||deletingCloud)return;
  if(syncPolicy()==="paused")return setSyncStatus("自动同步已暂停 · 点击同步可恢复","muted");
  if(editingExam()){deferredSync=true;setSyncStatus("练习结束后自动同步","muted");return;}
  deferredSync=false;
  syncQueue=syncQueue.then(()=>withAccountLock(id,async()=>{
    if(!active())return;
    if(editingExam()){deferredSync=true;return;}
    if(!navigator.onLine)return setSyncStatus("当前离线 · 学习记录已保存在本机","muted");
    setSyncStatus("正在同步学习记录…","muted");
    let revision;
    const saved=await syncState(client,id,active,remote=>{
      revision=localRevision;
      const candidate=remote?mergeCloudData(data,remote):data;
      if(remote&&$("#quiz-dialog").hasAttribute("open")&&candidate.quizzes[quizDay]){
        const list=attempts(candidate.quizzes[quizDay]);
        const shown=data.quizzes[quizDay];
        const pos=list.findIndex(item=>quizKey(item)===shownAttempt&&shown.answers.every((value,i)=>item.answers[i]===value));
        if(pos>0){
          const [active]=list.splice(pos,1);
          candidate.quizzes[quizDay]={...active,alternatives:list};
        }
      }
      return JSON.parse(JSON.stringify(candidate));
    },()=>syncPolicy()!=="known");
    if(!active()||!saved)return;
    setSyncPolicy("known");
    if(editingExam()){deferredSync=true;return;}
    // A local edit during the request already queued a fresh sync.
    if(revision!==localRevision){
      setSyncStatus("本机有新进度 · 等待同步","muted");
      return;
    }
    data=saved;
    document.dispatchEvent(new Event("studio-synced"));
    WORDS=[...BUILTIN_WORDS,...data.customWords];
    try{refreshExamArchive();}catch{}
    const persisted=saveData(false);
    renderAll();renderProfileHeader();renderAccountProfile();
    if(!persisted)return setSyncStatus("云端已保存 · 本机保存失败，请导出备份","bad");
    setSyncStatus("已同步 · 学习记录已保存到云端","good");
    if(pendingProfilePrompt){pendingProfilePrompt=false;maybePromptProfile();}
  })).catch(error=>{
    if(!active())return;
    if(error instanceof MissingCloudState){
      try{setSyncPolicy("paused");}catch{}
      setSyncStatus("云端记录已移除 · 点击同步可重新上传","muted");
      return;
    }
    if(String(error?.message).includes("VOCAB_UPGRADE_REQUIRED")){
      setSyncStatus("云端已拒绝此版写入，请先备份本机进度并刷新升级","bad");
      return;
    }
    record(client,"sync_failed",error);
    setSyncStatus("同步失败 · 请稍后重试","bad");
  });
  return syncQueue;
}
function authErrorMessage(error,{emailSend=false}={}){
  const raw=String(error?.message||"").toLowerCase(),code=String(error?.code||"");
  if(code==="over_email_send_rate_limit"||raw.includes("email rate limit")||(emailSend&&(error?.status===429||raw.includes("rate limit"))))return "邮件发送次数已达上限，请先检查收件箱和垃圾邮件，稍后再试";
  if(error?.status===429||code==="over_request_rate_limit"||raw.includes("rate limit"))return "操作过于频繁，请稍后再试";
  if(raw.includes("already registered")||raw.includes("user already"))return "该邮箱已注册，请直接登录；如邮箱尚未验证，可点「重发验证邮件」";
  if(code==="email_address_invalid"||raw.includes("invalid email")||raw.includes("invalid format")||raw.includes("unable to validate email")||(raw.includes("email address")&&raw.includes("invalid")))return "邮箱格式不正确";
  if(code==="weak_password"||raw.includes("password should be at least")||raw.includes("password is too short")||raw.includes("weak password"))return "密码不符合要求（至少 6 位）";
  if(raw.includes("password")&&(raw.includes("failed")||raw.includes("error")||raw.includes("unable")||raw.includes("could not")))return "密码修改失败，请稍后重试";
  if(raw.includes("email not confirmed"))return "邮箱还未完成验证，请查收验证邮件；如未收到，可点「重发验证邮件」";
  if(raw.includes("invalid login credentials"))return "邮箱或密码不正确";
  if(raw.includes("signups not allowed")||raw.includes("signup is disabled"))return "当前暂未开放注册";
  if(code==="otp_expired"||raw.includes("expired")||raw.includes("has expired"))return "验证码或链接已过期，请重新获取";
  if(raw.includes("failed to fetch")||raw.includes("fetch failed")||raw.includes("network")||code==="network_error")return "网络异常，请检查网络后重试";
  if(raw.includes("error sending")||raw.includes("smtp")||raw.includes("could not send"))return "邮件服务暂时不可用，请稍后再试";
  return error?.message||"服务暂时不可用，请稍后重试";
}
function authClientError(message){
 setSyncStatus(message,"bad");
 toast(message);
}
function authAction(task){
 if(authBusy)return;
 authBusy=true;
 const ids=["account-login","account-signup","forgot-password","reset-by-code","resend-verify","resend-verify-signedin","reset-password-save"];
 const nodes=ids.map(id=>document.getElementById(id)).filter(Boolean);
 const before=nodes.map(node=>[node,node.disabled]);
 nodes.forEach(node=>{node.disabled=true;});
 return Promise.resolve().then(task).catch(error=>{
  console.error("Auth action failed",error);
  const message=authErrorMessage(error);
  setSyncStatus(message,"bad");toast(message);
 }).finally(()=>{
  authBusy=false;
  for(const [node,disabled] of before)node.disabled=disabled;
 });
}
async function requestPasswordReset(){
 const email=$("#account-email").value.trim();
 if(!email)return authClientError("请先填写邮箱地址");
 const problem=emailFormatProblem(email);
 if(problem)return authClientError(problem);
 if(!supabaseClient){toast("云端服务未连接，请稍后再试");return;}
 const {error}=await supabaseClient.auth.resetPasswordForEmail(email,{redirectTo:location.origin+location.pathname});
 if(error){const message=authErrorMessage(error,{emailSend:true});setSyncStatus(message,"bad");toast(message);}
 else{setSyncStatus("重置邮件已发送：如果按钮点不动，复制邮件里的链接到浏览器打开","good");toast("重置密码邮件已发送，请查收（含垃圾箱）");}
}
async function consumeRecoveryLink(){
 const params=new URLSearchParams(location.search);
 const hash=new URLSearchParams(location.hash.replace(/^#/,""));
 const type=params.get("type")||hash.get("type");
 const tokenHash=params.get("token_hash");
 const errorCode=params.get("error_code")||hash.get("error_code");
 if(errorCode||(type==="recovery"&&!tokenHash&&!hash.get("access_token"))){
  history.replaceState({},"",location.pathname);
  toast("重置链接已失效，请在账号面板重新申请");
  return;
 }
 if(type!=="recovery"||!tokenHash)return;
 try{
  await startCloud();
  if(!supabaseClient){toast("云端服务暂不可用，请稍后重试");return;}
  const {error}=await supabaseClient.auth.verifyOtp({type:"recovery",token_hash:tokenHash});
  if(error)throw error;
  recoveryMode=true;openAccount();refreshAccountUI();
  history.replaceState({},"",location.pathname);
  toast("请设置新密码");
 }catch(error){
  history.replaceState({},"",location.pathname);
  toast("重置链接无效或已过期（"+authErrorMessage(error)+"），请重新申请");
 }
}
async function resendVerification(){
 const email=currentUser?.email||$("#account-email").value.trim();
 if(!email)return authClientError("请先填写邮箱地址");
 const problem=emailFormatProblem(email);
 if(problem)return authClientError(problem);
 if(!supabaseClient){await startCloud();}
 if(!supabaseClient){toast("云端服务暂不可用，请稍后再试");return;}
 const {error}=await supabaseClient.auth.resend({type:"signup",email});
 if(error){const message=authErrorMessage(error,{emailSend:true});setSyncStatus(message,"bad");toast(message);}
 else{setSyncStatus("验证邮件已重新发送，请查收邮箱","good");toast("验证邮件已重新发送，请查收邮箱");}
}
async function resetByEmailCode(){
 const email=$("#account-email").value.trim();
 const code=$("#reset-code").value.trim();
 const password=$("#reset-code-password").value;
 if(!email)return authClientError("请先填写邮箱地址");
 const problem=emailFormatProblem(email);
 if(problem)return authClientError(problem);
 if(!/^\d{6,10}$/.test(code))return authClientError("请输入邮件中的 8 位验证码");
 if(password.length<6)return authClientError("新密码至少 6 位");
 if(!supabaseClient){await startCloud();}
 if(!supabaseClient){toast("云端服务暂不可用，请稍后重试");return;}
 try{
  verifyingCode=true;
  const {error:verifyError}=await supabaseClient.auth.verifyOtp({email,token:code,type:"recovery"});
  if(verifyError)throw verifyError;
  const {error:updateError}=await supabaseClient.auth.updateUser({password});
  if(updateError)throw updateError;
  recoveryMode=false;
  try{sessionStorage.removeItem("vocab-recovery");}catch{}
  $("#reset-code").value="";$("#reset-code-password").value="";
  toast("密码已重置，当前账号已登录");
  refreshAccountUI();
 }catch(error){
  toast("重置失败："+authErrorMessage(error));
 }finally{verifyingCode=false;if(switching)location.reload();}
}
async function saveResetPassword(){
 const input=$("#reset-password"),password=input?.value||"";
 if(password.length<6){toast("新密码至少 6 位");return;}
 const {error}=await supabaseClient.auth.updateUser({password});
 if(error){toast(authErrorMessage(error));return;}
 recoveryMode=false;if(input)input.value="";
 setSyncStatus("密码已更新，当前账号已登录","good");toast("密码已更新");
 refreshAccountUI();
}
async function deleteCloudData(){
 if(!currentUser||!supabaseClient){toast("请先登录");return;}
 if(!window.confirm("确认删除云端学习数据？本机记录保留并暂停自动同步。其他设备仍可能上传副本。"))return;
 if(deletingCloud||switching)return;
 try{setSyncPolicy("paused");}catch{toast("无法暂停自动同步，未执行删除");return;}
 const id=currentUser.id,epoch=++accountEpoch,client=supabaseClient;
 const active=()=>epoch===accountEpoch&&!switching&&currentUser?.id===id&&client===supabaseClient;
 deletingCloud=true;
 clearTimeout(syncTimer);
 const removal=syncQueue.then(()=>withAccountLock(id,()=>deleteState(client,id,active)));
 syncQueue=removal.catch(()=>{});
 try{
   await removal;
   if(active())toast("云端学习数据已删除，本机记录仍保留");
 }catch(error){
   if(active())toast("未能确认删除："+authErrorMessage(error));
 }finally{
   deletingCloud=false;
   if(active())setSyncStatus("自动同步已暂停 · 点击同步可恢复","muted");
 }
}
async function signIn(){
  const email=$("#account-email").value.trim(),password=$("#account-password").value;
  if(!email&&!password)return authClientError("请输入邮箱和密码");
  if(!email)return authClientError("请输入邮箱地址");
  if(!password)return authClientError("请输入密码");
  const problem=emailFormatProblem(email);
  if(problem)return authClientError(problem);
  const {error}=await supabaseClient.auth.signInWithPassword({email,password});
  if(error){const message=authErrorMessage(error);setSyncStatus(message,"bad");toast(message);}
  else{toast("登录成功");pendingProfilePrompt=true;setTimeout(()=>{if(pendingProfilePrompt){pendingProfilePrompt=false;maybePromptProfile();}},3500);}
}
async function signUp(){
  const email=$("#account-email").value.trim(),password=$("#account-password").value;
  if(!email&&password.length<6)return authClientError("请输入邮箱，并设置至少 6 位密码");
  if(!email)return authClientError("请输入邮箱地址");
  const problem=emailFormatProblem(email);
  if(problem)return authClientError(problem);
  if(password.length<6)return authClientError("密码至少 6 位");
  const {data:result,error}=await supabaseClient.auth.signUp({email,password});
  if(error){record(supabaseClient,"signup_failed",error);const message=authErrorMessage(error,{emailSend:true});setSyncStatus(message,"bad");toast(message);}
  else if(!result.user?.identities?.length){setSyncStatus("该邮箱已注册，如邮箱尚未验证，可点「重发验证邮件」","bad");toast("该邮箱已注册，如邮箱尚未验证，可点「重发验证邮件」");}
  else if(!result.session){setSyncStatus("注册成功，请查收邮箱完成验证","good");toast("验证邮件已发送");}
  else{toast("注册成功");pendingProfilePrompt=true;setTimeout(()=>{if(pendingProfilePrompt){pendingProfilePrompt=false;maybePromptProfile();}},3500);}
}
let signingOut=false;
async function signOut(){
  if(signingOut||switching||!supabaseClient||!currentUser)return;
  const client=supabaseClient,id=currentUser.id;
  signingOut=true;
  try{
    try{await pushSettings?.stopForSignOut();}catch{toast("未能关闭本机手机推送，可在系统设置中关闭通知");}
    if(switching||client!==supabaseClient||currentUser?.id!==id)return;
    const {error}=await client.auth.signOut();
    if(error)throw error;
    leaveAccount();
  }catch{
    if(!switching)setSyncStatus("退出登录失败","bad");
  }finally{signingOut=false;}
}

import { setupInstallPrompt } from "./install-guide.js";
setupInstallPrompt();

function timerText(ms){
  const seconds=Math.floor(ms/1000);
  return String(Math.floor(seconds/60)).padStart(2,"0")+":"+String(seconds%60).padStart(2,"0");
}
function trackFocus(){
  if(!studyClock)return;
  if(studyDay!==todayKey()){closeStudy();return;}
  if(studyPaused)return;
  studyClock.active(!document.hidden && document.hasFocus());
  checkpoint();
  if(studyClock.idle()){
    $("#session-timer").textContent="计时已暂停 · 操作后继续 · "+timerText(studyClock.read());
    return;
  }
  const elapsed=studyClock.read(),left=Math.max(0,minimumMs-elapsed);
  const hint=left>0?"计时还差 "+timerText(left):"时长已达标 · 完成本组后检查小测条件";
  $("#session-timer").textContent="有效学习 "+timerText(elapsed)+" · "+hint;
}
function dailyPool(){
  const yesterday=new Date();
  yesterday.setDate(yesterday.getDate()-1);
  if(!data.daily[todayKey()]?.length&&!data.daily[localDateKey(yesterday)]?.length)return [];
  const ids=new Set(WORDS.map(word=>word.id));
  const studied=day=>(data.daily[day]||[]).filter(id=>ids.has(id));
  return quizPool(studied(todayKey()),studied(localDateKey(yesterday)));
}
function quizReady(){
  return Object.values(data.sessions||{}).some(s=>s.day===todayKey() && s.ms>=minimumMs)
    && (data.daily[todayKey()]||[]).length>=currentGoal();
}
function renderQuizEntry(poolSize){
  const quiz=data.quizzes?.[todayKey()];
  const ready=quizReady();
  const count=!quiz?(poolSize??dailyPool().length):0;
  $("#quiz-hint").textContent=quiz ? (quiz.answers.length===quiz.questions.length?"已完成 · "+quiz.answers.filter(Boolean).length+" / "+quiz.questions.length:"已答 "+quiz.answers.length+" / "+quiz.questions.length)
    : !ready?"需完成今日目标、单次学习 10 分钟并备齐 15 个不同的词（当前 "+count+"/15）。"
    : count<15?"还需学习 "+(15-count)+" 个不同的新词才能组成 15 道题。":"共 15 题，优先复习昨日 5 词，昨日不足时由今日词补齐。";
  $("#daily-test").disabled=!quiz && (!ready || count<15);
  $("#daily-test").textContent=quiz?(quiz.answers.length===quiz.questions.length?"查看成绩":"继续小测"):"开始小测";
}
let quizDay="",shownQuestion="",shownIndex=-1,shownAttempt="";
function displayAttempt(quiz){
 const select=$("#quiz-attempt");
 const list=attempts(quiz);
 select.hidden=list.length<2;
 select.replaceChildren();
 list.forEach((item,index)=>{
   const option=document.createElement("option");
   option.value=String(index);
   option.textContent="记录 "+(index+1)+" · 已答 "+item.answers.length+"/"+item.questions.length+" · 答对 "+item.answers.filter(Boolean).length;
   select.append(option);
 });
 select.onchange=()=>{
   if(data.quizzes[quizDay]!==quiz){drawQuiz();return;}
   const picked=list.splice(Number(select.value),1)[0];
   if(!picked)return;
   data.quizzes[quizDay]={...picked,alternatives:list};
   drawQuiz();
 };
}
function drawQuiz(){
  const quiz=data.quizzes[quizDay], index=quiz.answers.length, done=index>=quiz.questions.length;
  displayAttempt(quiz);shownAttempt=quizKey(quiz);
  shownIndex=index;shownQuestion=JSON.stringify(quiz.questions[index]);
  $("#quiz-count").textContent=done?"今日小测 · 完成":"今日小测 · "+(index+1)+" / "+quiz.questions.length;
  $("#quiz-question").textContent=done?"答对 "+quiz.answers.filter(Boolean).length+" / "+quiz.questions.length+" 题":quiz.questions[index].meaning;
  $("#quiz-answer-form").hidden=done;
  $("#quiz-results").replaceChildren();
  if(done){
    const missed=quiz.questions.filter((q,i)=>!quiz.answers[i]);
    if(missed.length){
      const title=document.createElement("p");title.className="quiz-results-title";title.textContent="需要复习的单词";
      $("#quiz-results").append(title);
      for(const q of missed){const line=document.createElement("p");line.textContent=q.meaning+" · "+q.word;$("#quiz-results").append(line);}
    }else{
      const title=document.createElement("p");title.className="quiz-results-title";title.textContent="全部答对，今天的词汇记得很牢。";
      $("#quiz-results").append(title);
    }
  }else{$("#quiz-answer").value="";$("#quiz-answer").focus();}
}
function openQuizDialog(){
 const dialog=$("#quiz-dialog");if(!dialog)return;
 if(typeof dialog.showModal==="function"){try{dialog.showModal();return;}catch{/* 回退 */}}
 dialog.setAttribute("open","");dialog.classList.add("dialog-fallback");
 document.body.classList.add("dialog-fallback-open");
}
function closeQuizDialog(){
 const dialog=$("#quiz-dialog");if(!dialog)return;
 if(typeof dialog.close==="function"){try{dialog.close();}catch{/* 回退 */}}
 dialog.removeAttribute("open");dialog.classList.remove("dialog-fallback");
 document.body.classList.remove("dialog-fallback-open");
}
function openQuiz(){
  quizDay=todayKey();
  if(!data.quizzes[quizDay]){
    const pool=dailyPool();
    if(!quizReady() || pool.length!==15){renderQuizEntry();return;}
    data.quizzes[quizDay]={attemptId:randomId(),questions:pool.map(id=>{const {word,meaning}=WORDS.find(w=>w.id===id);return {id,word,meaning};}),answers:[]};
    saveData();
  }
  openQuizDialog();drawQuiz();
}
function setupStudyTracking(){
  let displayedDay=todayKey();
  document.addEventListener("visibilitychange",trackFocus);
  window.addEventListener("focus",trackFocus);
  const pause=()=>{studyClock?.active(false);checkpoint(true);};
  window.addEventListener("blur",pause);
  window.addEventListener("pagehide",pause);
  document.addEventListener("visibilitychange",()=>{if(document.hidden)pause();});
  for(const event of ["pointerdown","keydown","input"]){
    $("#study-modal").addEventListener(event,()=>{
      if(!studyClock||studyPaused||document.hidden)return;
      studyClock.interact();trackFocus();
    },true);
  }
  window.addEventListener("pageshow",trackFocus);
  setInterval(()=>{
    if(studyClock)trackFocus();
    if(displayedDay!==todayKey()){
      displayedDay=todayKey();
      closeQuizDialog();renderHome();
    }
  },500);
  $("#daily-test").addEventListener("click",openQuiz);
  $("#quiz-answer-form").addEventListener("submit",event=>{
    event.preventDefault();
    if(quizDay!==todayKey()){closeQuizDialog();renderHome();return;}
    const quiz=data.quizzes[quizDay], question=quiz.questions[quiz.answers.length];
    if(shownAttempt!==quizKey(quiz)||shownIndex!==quiz.answers.length||shownQuestion!==JSON.stringify(question)){
      drawQuiz();toast("小测进度已更新，请按当前题目作答");return;
    }
    if(!question || !$("#quiz-answer").value.trim())return;
    const correct=isAnswerCorrect(question.word,$("#quiz-answer").value);
    quiz.answers.push(correct);
    if(!correct){
      const word=quizWord(question,WORDS,wordPacksLoaded);
      if(word)data.words[word.id]=scheduleMiss(wordState(word));
    }
    if(quiz.answers.length===quiz.questions.length)record(supabaseClient,"quiz_completed");
    saveData();renderQuizEntry();updateReviewBadge();drawQuiz();
  });
}

const LEGAL = {
 privacy: {
  title: '隐私政策',
  body: `<h3>我们保存什么</h3>
   <p>本应用默认把学习记录（单词进度、收藏、模考记录、精读批注、学习报告等）保存在你的浏览器本地。学习报告包括完成的单词、专注时长和阅读测验成绩。登录并开启同步后，这些记录会同步到你的账号。游客记录仅在主动确认导入后才会合并到账号。</p>
   <p>为统计每日访问次数与活跃用户，正式站会记录访问时间、随机浏览器标识和登录账号标识。运营工作台只读取按日汇总的数字。</p><h3>云端与第三方</h3>
   <ul><li>登录与数据同步：Supabase（服务器位于新加坡），仅在登录后使用</li><li>邮件服务：Resend，用于注册验证与找回密码</li><li>听力原声：来自 ieltsactualtests.com 的 CDN，播放时会产生该站点的网络请求</li><li>错误诊断：页面异常会以匿名设备 ID 上报到我们自己的 Supabase 表，仅含错误类型、页面、浏览器信息，不含学习内容</li></ul>
   <h3>可选的 AI 评分</h3>
   <p>确认提交后，Supabase 云函数会把题目、口语转写和可用的回答时长，或写作题目及作文正文，发送给 DeepSeek，用于生成参考分和修改建议。评分接口不接收原始录音。使用系统听写时，请另行查看设备的语音服务设置。请勿提交可识别个人身份的信息。</p>
   <p>服务端记录账号、评分类型和用量以管理额度。学习记录可能保存作答、分数及评语摘要，并随账号同步。取消评分仍可自行练习。恢复旧版记录需自行确认归属，登录后恢复的学习数据会参与同步，旧版原件留在本机。</p>
   <h3>你的控制权</h3>
   <p>你可以在账号面板「删除云端学习数据」；可以在浏览器设置中清除本地数据；如需彻底注销账号请联系开发者。我们不出售个人信息。上述服务提供方会为相应功能处理所需数据。</p>
   <h3>未成年人</h3>
   <p>未成年人请在监护人同意下使用本应用；赞助功能需监护人同意。</p>`
 },
 terms: {
  title: '用户协议',
  body: `<h3>服务性质</h3>
   <p>Vocab IELTS 是个人维护的免费学习工具，与雅思考试主办方（British Council、IDP、Cambridge）无任何关联，也不是官方产品。</p>
   <h3>内容来源</h3>
   <p>题库内容来自公开的考生回忆整理与开源数据集，仅供个人学习参考，可能存在错误或与真实考试不符；部分图表为按题目描述重建的示意图，不代表原题数据。</p>
   <h3>使用规则</h3>
   <ul><li>不得将内容用于商业转售或大规模分发</li><li>不得尝试破坏、攻击或滥用服务（包括诊断上报接口）</li><li>发现错误欢迎反馈，但不保证及时修复</li></ul>
   <h3>免责与赞助</h3>
   <p>我们会尽力保证数据安全，但不对学习效果、考试结果或数据丢失作担保。赞助完全自愿，不换取任何权益，也不影响功能使用。</p>`
 },
 about: {
  title: '关于',
  body: `<h3>Vocab IELTS</h3>
   <p>一个把「背单词、听说读写练习、实考真题、模考分析」放在一起的雅思学习工具，支持 PWA 安装与离线使用。</p>
   <ul><li>版本：<strong id="about-version"></strong></li><li>开源词库数据：<a href="https://github.com/designfuchen/word-atlas" target="_blank" rel="noopener">Word Atlas</a>（CC BY 4.0，已整理改编）</li><li>实考真题：来自 ieltsactualtests.com 的考生回忆重建，仅供个人学习</li></ul>
   <h3>备案信息</h3>
   <p>陕ICP备2026037769号-1 · <a href="https://beian.miit.gov.cn/" target="_blank" rel="noopener">工信部备案查询</a></p>
   <h3>联系</h3>
   <p>问题反馈 / 合作：<a id="about-contact" href="mailto:zzfan851@gmail.com">zzfan851@gmail.com</a></p>`
 }
};
function renderLegal(tab='privacy'){
 const item=LEGAL[tab]||LEGAL.privacy;
 const content=$("#legal-content");
 if(content){
  content.innerHTML=item.body;
  const v=content.querySelector("#about-version");if(v)v.textContent=APP_VERSION;
 }
 $$("[data-legal]").forEach(btn=>btn.classList.toggle("active",btn.dataset.legal===tab));
}
function openLegal(tab='privacy'){renderLegal(tab);$("#legal-modal").classList.add("open");$("#legal-modal").setAttribute("aria-hidden","false");}
function closeLegal(){$("#legal-modal").classList.remove("open");$("#legal-modal").setAttribute("aria-hidden","true");}
function renderSupport(amount){
 const cfg=window.VOCAB_SUPPORT||{};
 const body=$("#support-body");
 if(!body)return;
 body.replaceChildren();
 const hint=document.createElement("p");
 hint.textContent=amount&&amount!=="custom"?`你选择了 ¥${amount}，感谢支持！`:"选择上方金额，然后扫码赞赏（微信 / 支付宝均可）。";
 body.append(hint);
 const codes=[{key:"wechatQr",label:"微信赞赏码"},{key:"alipayQr",label:"支付宝赞赏码"}].filter(item=>cfg[item.key]);
 if(codes.length){
  const grid=document.createElement("div");
  grid.className="support-qr-grid";
  codes.forEach(item=>{
   const figure=document.createElement("figure");
   figure.className="support-qr";
   const img=document.createElement("img");
   img.src=cfg[item.key];img.alt=item.label;img.loading="lazy";img.decoding="async";
   img.onerror=()=>{figure.remove();};
   const cap=document.createElement("figcaption");
   cap.textContent=item.label;
   figure.append(img,cap);
   grid.append(figure);
  });
  body.append(grid);
 }
 if(cfg.afdian){
  const link=document.createElement("a");
  link.href=cfg.afdian;link.target="_blank";link.rel="noopener";
  link.className="primary-button";link.textContent="前往爱发电赞助";
  body.append(link);
 }
 if(!codes.length&&!cfg.afdian){
  const p=document.createElement("p");
  p.textContent="收款方式暂未配置：把微信/支付宝赞赏码图片放到 icons/ 下，或在 support-config.js 里填写爱发电链接即可启用。";
  body.append(p);
 }
 const contact=document.createElement("p");
 contact.textContent=`联系方式：${cfg.contact||"zzfan851@gmail.com"}`;
 body.append(contact);
}
function openSupport(){renderSupport();$("#support-modal").classList.add("open");$("#support-modal").setAttribute("aria-hidden","false");}
function closeSupport(){$("#support-modal").classList.remove("open");$("#support-modal").setAttribute("aria-hidden","true");}

let pushSettings;
const reminderKey=()=>STORAGE_KEY+":reminder";
function reminderConfig(){try{return JSON.parse(localStorage.getItem(reminderKey())||"{}")}catch{return{}}}
function saveReminderConfig(patch){try{localStorage.setItem(reminderKey(),JSON.stringify({...reminderConfig(),...patch}))}catch{}}
function requestNotificationPermission(){
 return new Promise(resolve=>{
  let settled=false;
  const done=permission=>{if(settled)return;settled=true;resolve(permission||"default");};
  try{
   const result=Notification.requestPermission(done);
   if(result&&typeof result.then==="function")result.then(done,()=>done(Notification.permission));
  }catch{done("denied");}
 });
}
function setupReminder(){
 const enabled=$("#reminder-enabled"),time=$("#reminder-time");
 if(!enabled||!time)return;
 const cfg=reminderConfig();
 enabled.checked=!!cfg.enabled;time.value=cfg.time||"20:00";
 enabled.addEventListener("change",()=>{
  saveReminderConfig({enabled:enabled.checked});
  toast(enabled.checked?"每日复习提醒已开启":"已关闭复习提醒");
  if(enabled.checked&&"Notification" in window&&Notification.permission!=="granted"){
   requestNotificationPermission().then(permission=>{if(permission==="granted")toast("通知权限已开启，到点会提醒你");}).catch(()=>{});
  }
 });
 pushSettings=setupPushSettings({getClient:()=>supabaseClient,getUser:()=>switching?null:currentUser,
  getConfig:()=>window.VOCAB_SUPABASE_CONFIG,getTime:()=>time.value||"20:00"});
 let timeRevision=0;
 time.addEventListener("change",async()=>{
  const revision=++timeRevision;
  const previous=reminderConfig().time||"20:00",next=time.value||"20:00";
  try{
   await pushSettings.updateTime();
   if(!switching)saveReminderConfig({time:next});
  }catch(error){
   if(!switching&&revision===timeRevision){time.value=reminderConfig().time||previous;toast(error.message);}
  }
 });
 setInterval(checkReminder,60000);
 setTimeout(checkReminder,4000);
}
const PUSH_PROMPT_SEEN_KEY="vocab-ielts-push-prompt-seen";
let pushPromptAttempts=0;
function pushPromptBlocked(){
 return !!(document.querySelector(".modal-backdrop.open")||document.querySelector("#service-gate.open"));
}
function closePushPrompt(){
 const modal=$("#push-permission-modal");
 modal?.classList.remove("open");
 modal?.setAttribute("aria-hidden","true");
}
function showPushPrompt(){
 if(!currentUser||!pushSettings)return false;
 if(pushSettings.isEnabled())return false;
 let seen="";try{seen=sessionStorage.getItem(PUSH_PROMPT_SEEN_KEY)||"";}catch{}
 if(seen==="1")return false;
 if(pushPromptBlocked())return false;
 try{sessionStorage.setItem(PUSH_PROMPT_SEEN_KEY,"1");}catch{}
 const modal=$("#push-permission-modal"),status=$("#push-permission-status"),btn=$("#push-permission-enable");
 const supported=pushSettings.isSupported?.()!==false;
 if(status)status.textContent=supported
  ?"开启后，好友消息和每日复习都可以通过系统通知提醒你。"
  :"当前浏览器不支持系统推送：iPhone / iPad 请先添加到主屏幕，再从图标打开。";
 if(btn)btn.textContent=supported?"开启手机推送":"知道了";
 modal?.classList.add("open");
 modal?.setAttribute("aria-hidden","false");
 return true;
}
function schedulePushPrompt(delay=1000){
 if(!currentUser||!pushSettings||pushSettings.isEnabled())return;
 let seen="";try{seen=sessionStorage.getItem(PUSH_PROMPT_SEEN_KEY)||"";}catch{}
 if(seen==="1")return;
 if(pushPromptAttempts>6)return;
 if(document.querySelector("#push-permission-modal")?.classList.contains("open"))return;
 setTimeout(()=>{
  if(!currentUser||!pushSettings||pushSettings.isEnabled())return;
  let prompted=false;try{prompted=sessionStorage.getItem(PUSH_PROMPT_SEEN_KEY)==="1";}catch{/* 隐私模式 */}if(prompted)return;
  if(pushPromptBlocked()){
   pushPromptAttempts++;
   schedulePushPrompt(2200);
   return;
  }
  pushPromptAttempts=0;
  if(showPushPrompt())toast("开启手机推送，不错过每日复习提醒");
 },Math.max(0,delay));
}
function setupPushPrompt(){
 document.addEventListener("click",()=>{
  if(!currentUser)return;
  pushPromptAttempts=0;
  schedulePushPrompt(1500);
 },{passive:true});
 $("#push-permission-close")?.addEventListener("click",closePushPrompt);
 $("#push-permission-later")?.addEventListener("click",closePushPrompt);
 $("#push-permission-modal")?.addEventListener("click",e=>{if(e.target.id==="push-permission-modal")closePushPrompt();});
 $("#push-permission-enable")?.addEventListener("click",async()=>{
  const btn=$("#push-permission-enable"),status=$("#push-permission-status");
  if(!currentUser){closePushPrompt();openAccount();return;}
  if(pushSettings?.isSupported?.()===false){closePushPrompt();toast("iPhone / iPad 请先添加到主屏幕，再从图标打开");return;}
  if(!pushSettings)return;
  btn.disabled=true;if(status)status.textContent="正在开启手机推送…";
  try{
   await pushSettings.enable();
   if(status)status.textContent="手机推送已开启，每日提醒和好友消息都会推送。";
   toast("手机推送已开启");
   setTimeout(closePushPrompt,700);
  }catch(error){
   if(status)status.textContent=(error instanceof Error&&error.message)||"无法开启推送，请稍后重试";
   btn.disabled=false;
  }
 });
}
function checkReminder(){
 const cfg=reminderConfig();
 if(!cfg.enabled||pushSettings?.refresh())return;
 const [hour,minute]=(cfg.time||"20:00").split(":").map(Number);
 const now=new Date();
 if(now.getHours()*60+now.getMinutes()<hour*60+(minute||0))return;
 const today=todayKey();
 if((data.daily?.[today]?.length||0)>0)return;
 try{if(localStorage.getItem(reminderKey()+":last")===today)return;localStorage.setItem(reminderKey()+":last",today);}catch{}
 const message="今天的单词/复习还没完成，花 5 分钟过一遍吧。";
 if("Notification" in window&&Notification.permission==="granted"){
  try{new Notification("Vocab IELTS 提醒",{body:message,icon:"./icons/icon-192.png"});return;}catch{}
 }
 toast(message);
}
async function updateStorageUsage(){
 const target=$("#storage-usage");
 if(!target)return;
 try{
  const estimate=await navigator.storage.estimate();
  const mb=(estimate.usage||0)/1024/1024;
  target.textContent=mb>=1?mb.toFixed(1)+" MB":Math.max(0,Math.round(mb*1024))+" KB";
 }catch{target.textContent="不可用";}
}
function setupStorageSettings(){
 updateStorageUsage();
 $("#clear-recordings")?.addEventListener("click",async()=>{
  if(!window.confirm("清理所有口语录音？清理后无法恢复，不影响其他学习记录。"))return;
  try{await clearStore("recordings");toast("口语录音已清理");updateStorageUsage();}
  catch{toast("清理失败，请稍后重试");}
 });
}
const RELEASE_SEEN_KEY="vocab-ielts-seen-release";
let releaseNotes=null;
function markReleaseSeen(version){try{localStorage.setItem(RELEASE_SEEN_KEY,version||APP_VERSION);}catch{}}
function renderReleaseModal(){
 const box=$("#whats-new-content");if(!box||!releaseNotes)return;
 const note=(releaseNotes.notes||[]).find(n=>n.version===APP_VERSION)||(releaseNotes.notes||[])[0];
 box.replaceChildren();
 if(!note)return;
 const h=document.createElement("h3");h.textContent=`v${note.version} · ${note.title||"本次更新"}`;box.append(h);
 if(note.date){const time=document.createElement("time");time.textContent=note.date;box.append(time);}
 if(note.summary){const p=document.createElement("p");p.textContent=note.summary;box.append(p);}
 if(Array.isArray(note.items)&&note.items.length){const ul=document.createElement("ul");note.items.forEach(item=>{const li=document.createElement("li");li.textContent=item;ul.append(li);});box.append(ul);}
}
async function setupReleaseNotes(){
 try{
  const res=await fetch(new URL("./release-notes.json",document.baseURI).href,{cache:"no-cache"});
  if(!res.ok)return;
  releaseNotes=await res.json();
 }catch{return;}
 const latest=(releaseNotes.notes||[])[0];
 const note=(releaseNotes.notes||[]).find(n=>n.version===APP_VERSION)||latest;
 if(!note)return;
 let seen="";try{seen=localStorage.getItem(RELEASE_SEEN_KEY)||"";}catch{}
 if(seen===note.version)return;
 const banners=[...document.querySelectorAll(".whats-new-banner")];
 if(!banners.length)return;
 for(const banner of banners){
  const title=banner.querySelector(".whats-new-title"),summary=banner.querySelector(".whats-new-summary");
  if(title)title.textContent=`v${note.version} · ${note.title||"本次更新"}`;
  if(summary)summary.textContent=note.summary||"";
  banner.classList.remove("hidden");
 }
 const hideAll=()=>{for(const banner of document.querySelectorAll(".whats-new-banner"))banner.classList.add("hidden");};
 const open=()=>{renderReleaseModal();const modal=$("#whats-new-modal");modal?.classList.add("open");modal?.setAttribute("aria-hidden","false");markReleaseSeen(note.version);hideAll();};
 document.querySelectorAll(".whats-new-open").forEach(btn=>btn.addEventListener("click",open));
 document.querySelectorAll(".whats-new-dismiss").forEach(btn=>btn.addEventListener("click",()=>{markReleaseSeen(note.version);hideAll();}));
 $("#whats-new-close")?.addEventListener("click",()=>{const modal=$("#whats-new-modal");modal?.classList.remove("open");modal?.setAttribute("aria-hidden","true");});
 $("#whats-new-modal")?.addEventListener("click",e=>{if(e.target.id==="whats-new-modal"){e.currentTarget.classList.remove("open");e.currentTarget.setAttribute("aria-hidden","true");}});
}
let autoUpdatePending=false, autoUpdateReloading=false, waitingWorker=null;
function autoUpdateBusy(){
 return updateBusy(currentView,document,!!studyClock,switching||deletingCloud||signingOut||verifyingCode||authBusy);
}
function applyPendingAutoUpdate(){
 if(autoUpdateReloading||(!autoUpdatePending&&!waitingWorker))return;
 if(document.visibilityState==="hidden"||autoUpdateBusy())return;
 if(waitingWorker){
   const worker=waitingWorker;
   waitingWorker=null;
   if(worker.state==="installed"){try{worker.postMessage({type:"SKIP_WAITING"});}catch{waitingWorker=worker;}}
 }
 if(!autoUpdatePending)return;
 autoUpdateReloading=true;
 location.reload();
}
function requestAutoUpdateReload(){
 autoUpdatePending=true;
 setTimeout(applyPendingAutoUpdate,400);
}
function setupUpdateBanner(registration){
 if(!registration)return;
 let hadController=!!navigator.serviceWorker.controller;
 const activate=worker=>{
  if(!worker)return;
  if(worker.state==="installed"){
   waitingWorker=worker;applyPendingAutoUpdate();
   return;
  }
  worker.addEventListener("statechange",()=>{
   if(worker.state==="installed"&&navigator.serviceWorker.controller){
    waitingWorker=worker;applyPendingAutoUpdate();
   }
  });
 };
 if(registration.waiting&&navigator.serviceWorker.controller)activate(registration.waiting);
 registration.addEventListener("updatefound",()=>activate(registration.installing));
 navigator.serviceWorker.addEventListener("controllerchange",()=>{
  if(!hadController){hadController=true;return;}
  requestAutoUpdateReload();
 });
 const check=()=>{if(navigator.onLine)registration.update().catch(()=>{});};
 if(document.readyState==="complete")setTimeout(check,800);else window.addEventListener("load",check,{once:true});
 document.addEventListener("visibilitychange",()=>{if(!document.hidden){check();setTimeout(applyPendingAutoUpdate,500);}});
 window.addEventListener("focus",check);
 setInterval(check,10*60*1000);
 setInterval(applyPendingAutoUpdate,3000);
 document.addEventListener("click",()=>setTimeout(applyPendingAutoUpdate,350),{passive:true});
}

async function aiGrade(payload){
 if(!supabaseClient||!currentUser)throw Error("请先登录后再使用 AI 批改");
 const fields=payload.kind==="speaking"?"题目、口语转写和可用的回答时长（不含录音）":"题目和作文正文";
 if(!confirm("同意通过 Supabase 将"+fields+"发送给 DeepSeek，用于 AI 评分和修改建议？请避免提交个人信息。取消不会发送。"))throw Error("已取消，未发送给 AI 评分服务");
 const {data,error}=await supabaseClient.functions.invoke("ai-grade",{body:payload});
 if(error)throw Error(error.message||"AI 批改失败，请稍后再试");
 if(data&&data.error)throw Error(data.error);
 return data;
}
const SERVICE_KEY="vocab-ielts-service-mode";
let serviceMode=(()=>{try{return localStorage.getItem(SERVICE_KEY)||""}catch{return ""}})();
function serviceName(mode){return mode==="cet4"?"四级":mode==="cet6"?"六级":"雅思"}
function renderCet4(){/* 四级分区为静态骨架，暂无动态数据 */}
function applyServiceMode(mode,save){
 serviceMode=mode;
 if(save){try{localStorage.setItem(SERVICE_KEY,mode)}catch{}}
 document.body.dataset.service=mode||"";
 for(const [id,show] of [["nav-ielts",mode!=="cet4"&&mode!=="cet6"],["nav-cet4",mode==="cet4"],["nav-cet6",mode==="cet6"],["mobile-nav-ielts",mode!=="cet4"&&mode!=="cet6"],["mobile-nav-cet4",mode==="cet4"],["mobile-nav-cet6",mode==="cet6"]]){
  const node=document.getElementById(id);if(node)node.classList.toggle("hidden",!show);
 }
 const label=document.getElementById("side-service-label");if(label)label.textContent=serviceName(mode);
 const mobileSwitch=document.getElementById("mobile-service-switch");if(mobileSwitch)mobileSwitch.textContent=serviceName(mode);
 try{refreshPresenceMode();}catch{}
}
function openServiceGate(required){
 const gate=document.getElementById("service-gate");if(!gate)return;
 document.getElementById("service-gate-close")?.classList.toggle("hidden",!!required);
 gate.dataset.required=required?"1":"0";
 gate.classList.add("open");gate.setAttribute("aria-hidden","false");
 document.querySelectorAll(".service-option").forEach(btn=>btn.classList.toggle("selected",btn.dataset.service===serviceMode));
}
function closeServiceGate(){
 const gate=document.getElementById("service-gate");if(!gate)return;
 if(gate.dataset.required==="1")return;
 gate.classList.remove("open");gate.setAttribute("aria-hidden","true");
}
function chooseService(mode){
 applyServiceMode(mode,true);
 const gate=document.getElementById("service-gate");
 if(gate){gate.dataset.required="0";gate.classList.remove("open");gate.setAttribute("aria-hidden","true");}
 if(mode==="cet4"){setView("cet4");updateCet4HomeMeta();updateCet4Home();}
 else if(mode==="cet6"){setView("cet6");}
 else{setView("home");}
 if(mode==="ielts"&&!onboardingSeen())setTimeout(()=>openOnboarding(),700);
}
function setupServiceGate(){
 document.querySelectorAll(".service-option").forEach(btn=>btn.addEventListener("click",()=>chooseService(btn.dataset.service)));
 document.getElementById("switch-service")?.addEventListener("click",()=>openServiceGate(false));
 document.getElementById("mobile-service-switch")?.addEventListener("click",()=>openServiceGate(false));
 document.getElementById("service-gate-close")?.addEventListener("click",closeServiceGate);
 const gate=document.getElementById("service-gate");
 gate?.addEventListener("click",e=>{if(e.target===gate)closeServiceGate();});
 const mode=serviceMode;
 applyServiceMode(mode,false);
 if(mode==="cet4")setView("cet4");
 else if(mode==="cet6")setView("cet6");
 if(!mode)setTimeout(()=>openServiceGate(true),300);
}
const ONBOARDING_KEY='vocab-ielts-onboarding-v1';
const ONBOARDING=[
 {eyebrow:'WELCOME',title:'欢迎使用 Vocab IELTS',paragraphs:['这是一个把「背单词、听说读写真题、模考分析、AI 批改」放在一起的雅思学习工具，已经可以安装到手机/电脑桌面使用。','第一次打开只需要 1 分钟看完这 7 页，以后可以在侧边栏「新手指南」里重看。']},
 {eyebrow:'DAILY STUDY',title:'每天先完成「今日学习」',paragraphs:['首页的「开始今日学习」会从词库中安排新词，并根据你的记忆情况自动安排复习。'],bullets:['建议每天 15–20 个新词，少量多次比一次背很多有效','到期词汇会自动出现在「复习计划」，先复习再学新词','每个单词都要依次通过「看词记忆 → 听发音拼词 → 看意思拼单词」三个模式']},
 {eyebrow:'WORD LIBRARY',title:'单词库：7795 个词',paragraphs:['「单词库」里包含雅思 6 个主题词、雅思基础/核心/进阶三档（4417 词）和高中核心/认知/基础（3206 词）。'],bullets:['支持中英文搜索、按主题/难度/状态筛选','单词卡片可以收藏、查看例句/搭配、切换朗读音色','支持 CSV 导入/导出和本机备份']},
 {eyebrow:'PRACTICE TESTS',title:'听说读写：433 套实考真题',paragraphs:['「听说读写」里收录了实考真题：阅读 221 篇、听力 51 套、写作 80 套、口语 81 套，按科目切换查看。'],bullets:['写作题点「随机换一题」可以换一套；听力和口语可以直接播放/录音','实考真题需要先点一次「导入内置实考真题」，导入后保存在本机']},
 {eyebrow:'MOCK EXAM',title:'模考 + 错题分析',paragraphs:['「学术类单科模考」会从真题库随机组卷，交卷后给出 Band、分篇/题型正确率、逐题错因和原文定位。'],bullets:['最近 3 次模考可以回看完整分析','听力/阅读错题会标出「原文定位」，点「查看原文」直接高亮答案句','写作模考交卷后可做 AI 批改']},
 {eyebrow:'AI FEEDBACK',title:'AI 批改（登录后可用）',paragraphs:['登录账号后，写作练习/模考可以点「AI 批改」，获得四项评分、逐句纠错和改写建议；口语有语音转写后也可以批改。'],bullets:['每天 20 次，结果会记入「学习统计 → AI 批改记录」','未登录也可以使用其他全部功能']},
 {eyebrow:'SYNC & INSTALL',title:'同步、安装和安全',paragraphs:['登录后，单词进度、收藏、模考记录、精读批注和学习报告会同步到云端，手机和电脑可以接着学。'],bullets:['点右上角「安装」查看此设备的安装方式，已加载过的内容支持离线使用','侧边栏「关于与条款」可查看隐私政策、用户协议；「支持开发」是自愿打赏','遇到问题可在账号面板「复制诊断信息」反馈']},
 {eyebrow:'READY',title:'开始吧',paragraphs:['建议节奏：每天 15–20 个新词，每周 1 次单科模考 + 1 篇写作 AI 批改。'],bullets:['先完成首页「开始今日学习」','再去「单词库」挑一个主题拓展词汇','最后用「听说读写」做一次真题练习']}
];
let onboardingIndex=0,onboardingAutoTimer=null;
function onboardingSeen(){try{return localStorage.getItem(ONBOARDING_KEY)==='1'}catch{return true}}
function renderOnboarding(){
 const slide=ONBOARDING[onboardingIndex]||ONBOARDING[0];
 const eyebrow=$("#onboarding-eyebrow"),title=$("#onboarding-title"),content=$("#onboarding-content"),dots=$("#onboarding-dots");
 if(!eyebrow||!title||!content||!dots)return;
 eyebrow.textContent=slide.eyebrow;title.textContent=slide.title;
 content.replaceChildren();
 (slide.paragraphs||[]).forEach(text=>{const p=document.createElement("p");p.textContent=text;content.append(p);});
 if(slide.bullets&&slide.bullets.length){const ul=document.createElement("ul");slide.bullets.forEach(text=>{const li=document.createElement("li");li.textContent=text;ul.append(li);});content.append(ul);}
 dots.replaceChildren();
 ONBOARDING.forEach((_,i)=>{const dot=document.createElement("span");dot.className="onboarding-dot"+(i===onboardingIndex?" active":"");dots.append(dot);});
 const prev=$("#onboarding-prev"),next=$("#onboarding-next");
 if(prev)prev.disabled=onboardingIndex===0;
 if(next)next.textContent=onboardingIndex===ONBOARDING.length-1?"开始使用":"下一步";
}
function openOnboarding(){
 onboardingIndex=0;renderOnboarding();
 $("#onboarding-modal").classList.add("open");$("#onboarding-modal").setAttribute("aria-hidden","false");
}
function closeOnboarding(){
 $("#onboarding-modal").classList.remove("open");$("#onboarding-modal").setAttribute("aria-hidden","true");
 try{localStorage.setItem(ONBOARDING_KEY,"1")}catch{}
}
function setupOnboarding(){
 if(!$("#onboarding-modal"))return;
 $("#onboarding-prev")?.addEventListener("click",()=>{onboardingIndex=Math.max(0,onboardingIndex-1);renderOnboarding();});
 $("#onboarding-next")?.addEventListener("click",()=>{
  if(onboardingIndex>=ONBOARDING.length-1){closeOnboarding();toast("开始学习吧！");return;}
  onboardingIndex+=1;renderOnboarding();
 });
 $("#onboarding-skip")?.addEventListener("click",closeOnboarding);
 $("#onboarding-close")?.addEventListener("click",closeOnboarding);
 $("#onboarding-modal")?.addEventListener("click",e=>{if(e.target.id==="onboarding-modal")closeOnboarding();});
 $("#open-onboarding")?.addEventListener("click",openOnboarding);
 $("#open-onboarding-2")?.addEventListener("click",openOnboarding);
 document.addEventListener("keydown",e=>{
  if(e.key==="Escape"&&$("#onboarding-modal")?.classList.contains("open"))closeOnboarding();
 });
 if(!onboardingSeen()&&!isTemporaryPreview()&&serviceMode==="ielts"){
  onboardingAutoTimer=setTimeout(()=>{if(!$("#onboarding-modal")?.classList.contains("open")&&!$("#service-gate")?.classList.contains("open"))openOnboarding();},1600);
 }
}
function init(){
  setupExams(()=>currentUser?.id||"guest",()=>data.examEntries||{},(id,entry)=>{data.examEntries??={};data.examEntries[id]=entry;saveData();});
  setupArchive({
   getArchive:()=>data.examArchive||[],
   saveRecord:record=>{data.examArchive=[record,...(data.examArchive||[]).filter(x=>x.examId!==record.examId)].slice(0,600);saveData();refreshExamArchive();toast("已归档到「过往真题」");},
   removeRecord:examId=>{data.examArchive=(data.examArchive||[]).filter(x=>x.examId!==examId);saveData();refreshExamArchive();toast("已删除归档记录");},
   openExam:(examId,skill)=>{setView("practice");window.__openRealExam?.(examId,skill);}
  });
  refreshExamArchive();
  consumeRecoveryLink();
  setupPartners({getClient:()=>supabaseClient,getUser:()=>currentUser,getProfile:()=>data.profile,getService:()=>serviceMode,toast,openAccount});
  setupStudyTracking();
  $("#ops-export").onclick=async()=>{
    try{await sendActivity(supabaseClient,true);}
    catch{$("#operations p").textContent="导出失败，请核对运营权限和统计服务。";}
  };
  $("#ops-open").classList.toggle("hidden",new URLSearchParams(location.search).get("ops")!=="1");
  for(const id of ["ops-open","ops-refresh"])$("#"+id).onclick=()=>showOperations(supabaseClient);
  const date=new Date();$("#today-date").textContent=date.toLocaleDateString("zh-CN",{month:"long",day:"numeric",weekday:"long"});
  $$(".nav-item[data-view],.mobile-nav-item[data-view]").forEach(b=>b.addEventListener("click",()=>setView(b.dataset.view)));
  $$("[data-go]").forEach(b=>b.addEventListener("click",()=>setView(b.dataset.go)));
  $("#theme-toggle").addEventListener("click",toggleTheme);$("#top-theme").addEventListener("click",toggleTheme);
  $("#start-learning").addEventListener("click",runHomeAction);
  $("#study-quiz")?.addEventListener("click",()=>{closeStudy();openQuiz();});
  $("#start-review")?.addEventListener("click",startReview);
  $("#start-review-hero")?.addEventListener("click",startReview);
  $("#edit-goal").addEventListener("click",()=>{
   const current=currentGoal();
   const n=prompt("设置每日学习目标（5–100 个单词）",current);
   if(n===null)return;
   const next=Math.max(5,Math.min(100,parseInt(n,10)||current));
   data.goal=next;
   const plan=data.journey?.["ielts-plan"]?.value;
   if(plan){plan.minutes=minutesForDailyWords(next,plan.minutes||30);plan.at=Date.now();}
   saveData();renderHome();toast("每日目标已更新");
  });
  $("#search-input").addEventListener("input",e=>{
    if(e.isComposing)return;
    clearTimeout(librarySearchTimer);librarySearchTimer=setTimeout(resetLibrarySearch,110);
  });
  $("#search-input").addEventListener("compositionend",resetLibrarySearch);
  for(const id of ["category","status","difficulty"])$(`#${id}-filter`).addEventListener("change",resetLibrarySearch);
  for(const [prefix,grid] of [["library","#word-grid"],["review","#review-grid"]]){
    for(const [direction,delta] of [["prev",-1],["next",1]]){
      $(`#${prefix}-${direction}`).addEventListener("click",()=>{
        if(prefix==="library"){libraryPage+=delta;renderLibrary();}else{reviewPage+=delta;renderReview();}
        $(grid).focus({preventScroll:true});
        $(grid).scrollIntoView({block:"start"});
      });
    }
  }
  $("#start-filtered-study").addEventListener("click",()=>{
    const list=filterLibrary();
    if(!list.length){toast("当前筛选下没有可练习的单词");return;}openStudy(list.slice(0,20));
  });
  $("#add-word-button").addEventListener("click",()=>openWordEditor());
  $("#word-editor-close").addEventListener("click",closeWordEditor);
  $("#word-editor-modal").addEventListener("click",e=>{if(e.target.id==="word-editor-modal")closeWordEditor();});
  $("#save-custom-word").addEventListener("click",saveCustomWord);
  $("#edit-word").addEventListener("keydown",e=>{if(e.key==="Enter")$("#edit-meaning").focus();});
  $("#import-words-button").addEventListener("click",()=>$("#import-words-file").click());
  $("#import-words-file").addEventListener("change",async e=>{const f=e.target.files?.[0];if(f)await importWordsCSV(f);e.target.value="";});
  $("#export-words-button").addEventListener("click",exportWordsCSV);
  $("#backup-data-button").addEventListener("click",backupData);
  $("#restore-data-button").addEventListener("click",()=>$("#restore-data-file").click());
  $("#restore-data-file").addEventListener("change",async e=>{const f=e.target.files?.[0];if(f)await restoreDataFile(f);e.target.value="";});
  document.addEventListener("click",e=>{
    const edit=e.target.closest("[data-edit-word]");if(edit){e.stopPropagation();const w=WORDS.find(x=>x.id===edit.dataset.editWord);if(w)openWordEditor(w);return;}
    const del=e.target.closest("[data-delete-word]");if(del){e.stopPropagation();deleteCustomWord(del.dataset.deleteWord);return;}
    const fav=e.target.closest("[data-fav]");if(fav){e.stopPropagation();toggleFavorite(fav.dataset.fav);return;}
    const card=e.target.closest("article[data-word]");if(card){showWordDetail(card.dataset.word);return;}
    const speaker=e.target.closest("[data-speak]");if(speaker){speak(speaker.dataset.speak);return;}
    const wod=e.target.closest("button[data-word]");if(wod){showWordDetail(wod.dataset.word);}
  });
  $("#quiz-dialog .close-button")?.addEventListener("click",event=>{event.preventDefault();closeQuizDialog();});
  $("#quiz-dialog")?.addEventListener("click",event=>{if(event.target.id==="quiz-dialog")closeQuizDialog();});
  document.addEventListener("keydown",event=>{if(event.key==="Escape"&&$("#quiz-dialog")?.hasAttribute("open"))closeQuizDialog();});
  $("#close-study").addEventListener("click",closeStudy);$("#finish-study").addEventListener("click",()=>{
  const mode=$("#finish-study").dataset.mode;
  if(mode==="continue"){continuePractice();return;}
  closeStudy();startDailyStudy();
 });
  $("#study-modal").addEventListener("click",e=>{if(e.target.id==="study-modal")closeStudy();});
  $("#reveal-answer").addEventListener("click",reveal);$("#know-word").addEventListener("click",()=>passCurrentMode());
 $("#dont-know").addEventListener("click",()=>{
  if(answerPending||answerCommitted||!canAnswerCard())return;
  const word=sessionWords[sessionIndex];
  if(!word)return;
  window.leaveWord?.(false);markCardMiss(word);
  reveal();$("#answer-feedback").textContent="先看一遍释义，再点「认识这个词」进入下一关。";$("#answer-feedback").className="answer-feedback";});
  $("#switch-mode").addEventListener("click",()=>{toast("每个单词需要依次通过三个模式：看词记忆 → 听发音拼词 → 看意思拼单词");});
  $("#check-answer").addEventListener("click",()=>{
    if(answerPending||answerCommitted||!canAnswerCard()||currentWordMode===0)return;
    const generation=studyGeneration; const w=sessionWords[sessionIndex],answer=$("#type-answer").value;
    if(isAnswerCorrect(w.word,answer)){
      $("#answer-feedback").textContent="回答正确，进入下一步…";$("#answer-feedback").className="answer-feedback good";
      answerPending=true;
      setTimeout(()=>{if(generation===studyGeneration && $("#study-modal").classList.contains("open"))passCurrentMode();},500);
    }else{
      markCardMiss(w);
      answerAttempts++;
      if(answerAttempts>=3){
        answerAttempts=0;
        $("#answer-feedback").textContent=`正确答案：${w.word}。请照着输入一次，通过这一关。`;
        $("#answer-feedback").className="answer-feedback bad";
      }else{
        $("#answer-feedback").textContent=`还差一点，再试一次（剩余 ${3-answerAttempts} 次机会）`;
        $("#answer-feedback").className="answer-feedback bad";
      }
    }
  });
  $("#type-answer").addEventListener("keydown",e=>{if(e.key==="Enter")$("#check-answer").click();});
  $("#account-button").addEventListener("click",openAccount);$("#account-close").addEventListener("click",closeAccount);
  $("#open-legal")?.addEventListener("click",()=>openLegal("privacy"));
  $("#open-support")?.addEventListener("click",openSupport);
  $("#legal-close")?.addEventListener("click",closeLegal);
  $("#legal-modal")?.addEventListener("click",e=>{if(e.target.id==="legal-modal")closeLegal();});
  $$("[data-legal]").forEach(btn=>btn.addEventListener("click",()=>renderLegal(btn.dataset.legal)));
  $("#legal-privacy")?.addEventListener("click",()=>openLegal("privacy"));
  $("#legal-terms")?.addEventListener("click",()=>openLegal("terms"));
  $("#legal-support-link")?.addEventListener("click",openSupport);
  $("#footer-privacy")?.addEventListener("click",()=>openLegal("privacy"));
  $("#footer-terms")?.addEventListener("click",()=>openLegal("terms"));
  $("#footer-support")?.addEventListener("click",openSupport);
  $("#support-close")?.addEventListener("click",closeSupport);
  $("#support-modal")?.addEventListener("click",e=>{if(e.target.id==="support-modal")closeSupport();});
  $$(".support-tier").forEach(btn=>btn.addEventListener("click",()=>{
   $$(".support-tier").forEach(b=>b.classList.toggle("selected",b===btn));
   let amount=btn.dataset.amount;
   if(amount==="custom"){
    const input=window.prompt("输入赞助金额（元，1–500）","6");
    const value=Number(input);
    if(!input||!Number.isFinite(value)||value<=0||value>500){toast("金额需在 1–500 元之间");return;}
    amount=Math.round(value);
   }
   renderSupport(amount);
  }));
  register("words","六级词汇",()=>setView("cet6-vocab"));
  mountJourney({loadCet4Library,data:()=>data,save:()=>saveData(),switch:()=>openServiceGate(false),setView,aiGrade,toast,onChange:()=>{updateCet6Home();updateCet4Home();if(serviceMode==="ielts")renderHome();}});
  setupReminder();setupPushPrompt();setupStorageSettings();setupOnboarding();setupServiceGate();
  setupCet4({draftScope:()=>STORAGE_KEY,getState:()=>data.cet4,save:()=>saveData(),toast,getPlan:()=>data.journey?.["cet4-plan"]?.value,getAccountKey:()=>currentUser?.id||"guest"});
  setupCet6({getState:()=>data.cet6,save:()=>saveData(),toast,getPlan:()=>data.journey?.["cet6-plan"]?.value,getAccountKey:()=>currentUser?.id||"guest"});
  setupCet4Mock({getState:()=>data.cet4,save:()=>saveData(),toast,onSubmit:()=>updateCet4Home()});
  $("#save-profile")?.addEventListener("click",saveAccountProfile);
  $("#forgot-password")?.addEventListener("click",()=>authAction(requestPasswordReset));
  $("#reset-by-code")?.addEventListener("click",()=>authAction(resetByEmailCode));
  $("#resend-verify")?.addEventListener("click",()=>authAction(resendVerification));
  $("#resend-verify-signedin")?.addEventListener("click",()=>authAction(resendVerification));
  $("#reset-password-save")?.addEventListener("click",()=>authAction(saveResetPassword));
  $("#recover-legacy").addEventListener("click",recoverLegacy);
  $("#import-guest").addEventListener("click",()=>importGuest(false));
  $("#import-guest-full")?.addEventListener("click",()=>importGuest(true));
  $("#restore-pre-merge")?.addEventListener("click",restorePreMerge);
  $("#delete-cloud-data")?.addEventListener("click",deleteCloudData);
  $("#edit-avatar")?.addEventListener("click",openAvatarPicker);
  $("#avatar-close")?.addEventListener("click",closeAvatarPicker);
  $("#avatar-save")?.addEventListener("click",saveAvatar);
  $("#avatar-modal")?.addEventListener("click",e=>{if(e.target.id==="avatar-modal")closeAvatarPicker();});
  $("#avatar-file")?.addEventListener("change",e=>{const file=e.target.files?.[0];if(file)handleAvatarUpload(file);e.target.value="";});
  $("#account-name")?.addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();saveAccountProfile();}});
  renderProfileHeader();
  $("#account-modal").addEventListener("click",e=>{if(e.target.id==="account-modal")closeAccount();});
  $("#account-login").addEventListener("click",()=>authAction(signIn));$("#account-signup").addEventListener("click",()=>authAction(signUp));$("#account-logout").addEventListener("click",signOut);$("#sync-now").addEventListener("click",manualSync);
  $("#top-theme").addEventListener("click",toggleTheme);
  try{if(localStorage.getItem("vocab-ielts-theme")==="dark")document.body.classList.add("dark");}catch{}
  showLaunchWordmark();
  renderCurrentView();
  if(dataLoadCorrupt)setTimeout(()=>toast("本地记录读取失败，已暂停写入和同步，请保留浏览器数据"),1200);
  setupReleaseNotes();
  setTimeout(()=>applyDeepLink(0),900);
  setTimeout(()=>schedulePushPrompt(1200),1600);
  if(!hasCloudConfig())refreshAccountUI();
  else{
    const start=()=>startCloud().then(()=>flush(supabaseClient));
    const idle=()=>typeof window.requestIdleCallback==="function"?window.requestIdleCallback(start,{timeout:1400}):setTimeout(start,250);
    if(document.readyState==="complete")idle();else window.addEventListener("load",idle,{once:true});
  }
  let hiddenSince=0;
  document.addEventListener("visibilitychange",()=>{
    if(document.hidden){hiddenSince=Date.now();return;}
    if(hiddenSince&&Date.now()-hiddenSince>=30000&&currentUser)scheduleCloudSync();
    hiddenSince=0;
  });
  window.addEventListener("online",()=>{flush(supabaseClient);if(!supabaseClient&&hasCloudConfig())startCloud();else if(currentUser)syncFromCloud();});
  window.addEventListener("offline",()=>{if(currentUser)setSyncStatus("当前离线 · 学习记录已保存在本机","muted");});
  const copyDiag=$("#copy-diagnostics");
  if(copyDiag)copyDiag.addEventListener("click",async()=>{
   const text=diagnosticsText();
   try{await navigator.clipboard.writeText(text);toast("诊断信息已复制");}
   catch{window.prompt("复制以下诊断信息发给开发者：",text);}
  });
  window.__vocabSpeak=speak;
  window.__vocabAddWord=(word,mode)=>{if(mode==="cet4"){addCet4Word(word);toast("已加入今日四级学习");}else if(mode==="cet6"){addCet6Word(word);toast("已加入今日六级学习");}};
  window.__vocabAutoSpeak=autoSpeakWord;
  window.__vocabSpeechError=reportSpeechError;
  window.__vocabCreateAudio=createAudioElement;
  window.__vocabPlayAudio=playAudioElement;
  window.__vocabStopAudio=stopAudioElement;
  document.addEventListener("pointerdown",primeSpeech,{once:true,passive:true});
  window.__aiGrade=aiGrade;
  window.__vocabSpeakLong=speakLong;
  window.__vocabStopSpeech=()=>{try{speechGen++;speechSynthesis.cancel();}catch{}};
  populateVoiceSelect();
  if("speechSynthesis" in window) speechSynthesis.onvoiceschanged=populateVoiceSelect;
  // 词库包按需加载：首屏先渲染，空闲时预取；打开单词库/复习时若未就绪会等待加载完成。
  const prefetch=()=>ensureWordPacks();
  if(typeof window.requestIdleCallback==="function")window.requestIdleCallback(prefetch,{timeout:1500});else setTimeout(prefetch,300);
}
function isTemporaryPreview(){
  const query=new URLSearchParams(location.search);
  return query.has("eo_time")||query.has("eo_token");
}
async function boot(){
  if(hasCloudConfig()){
    const recoveryHash=new URLSearchParams(location.hash.slice(1)).get("type")==="recovery";
    try{currentUser=await connectCloud();}catch{supabaseClient=null;}
    if(currentUser){
      recoveryMode=recoveryHash;
      STORAGE_KEY=storageKey(currentUser.id);

    }
  }
  data=loadData();
  data.studio=mergeStudio(data.studio);
  // Keep pre-upgrade local keys untouched. Only migrate within this account.
  if(!dataLoadCorrupt)try{
    const prefix=STORAGE_KEY+':studio:';
    if(!localStorage.getItem(prefix+'migrated')){
      const source=localStorage.getItem(prefix+'source')||crypto.randomUUID();
      localStorage.setItem(prefix+'source',source);
      const legacy=legacyStudio(localStorage,prefix,source);
      const found=Object.keys(legacy.notes).length||Object.keys(legacy.days).length;
      if(found)data.studio=mergeStudio(data.studio,legacy);
      if(!found||saveData(false))localStorage.setItem(prefix+'migrated','1');
    }
  }catch{console.warn('Studio import deferred')}
  data.quizzes=mergeQuizzes(data.quizzes);
  WORDS=[...BUILTIN_WORDS,...data.customWords];
  init();
  try {setupMotion(chooseService,()=>data,()=>dueWords().length,startReview);studio(()=>WORDS, STORAGE_KEY, {
    state:()=>data.studio??=mergeStudio(),
    persist:()=>saveData(),
    status:()=>!currentUser?'游客模式，仅保存在本机':syncPolicy()==='paused'?'同步已暂停，仅保存在本机':'随账号同步'
  });} catch (error) {console.error('UI initialization',error)}
  if(supabaseClient){
    startCloud();
    try{
      recoveryMode=recoveryMode||sessionStorage.getItem("vocab-recovery")==="1";
      pendingProfilePrompt=sessionStorage.getItem("vocab-profile-prompt")==="1";
      sessionStorage.removeItem("vocab-recovery");
      sessionStorage.removeItem("vocab-profile-prompt");
    }catch{}
    if(recoveryMode)openAccount();
  }
}
boot();
if("serviceWorker"in navigator&&window.isSecureContext&&!import.meta.env.DEV&&!isTemporaryPreview()){
  const register=()=>navigator.serviceWorker.register(new URL("./sw.js",document.baseURI)).then(reg=>{try{setupUpdateBanner(reg);}catch(error){console.debug("Update banner unavailable",error);}}).catch(error=>console.debug("Offline mode unavailable",error));
  if(document.readyState==="complete")register();else window.addEventListener("load",register,{once:true});
}
