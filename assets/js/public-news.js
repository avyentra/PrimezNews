/* Public article reader. Render editorial text as text, never HTML. */
(function(){
 'use strict';
 const api=window.PrimezAPI,el=id=>document.getElementById(id),box=el('newsContent'),message=el('newsMessage');
 const legacyStory=new URLSearchParams(location.search).get('story');
 const fallback=document.documentElement?.dataset.newsFallback;
 const missingPath=/^\/news\/([^/]+)\/?$/.exec(location.pathname.replace(/^\/PrimezNews(?=\/)/,''));
 if(fallback&&(!missingPath||!/^[-a-z0-9%]+$/i.test(missingPath[1])))return;
 if(legacyStory){
  const robots=document.querySelector('meta[name="robots"]')||document.createElement('meta');
  robots.name='robots';
  robots.content='noindex,follow';
  if(!robots.parentNode)document.head.append(robots);
 }
 const id=legacyStory||document.documentElement?.dataset.storyId;
 let routeSlug=missingPath?.[1]||'';
 try{routeSlug=decodeURIComponent(routeSlug);}catch{return;}
 let records=[],ads=[],refreshing=false,loaded=false,sequence=0;
 const lang=()=>window.PrimezLanguage?.get()||'pa';
 const copy=(pa,hi,en)=>({pa,hi,en}[lang()]);
 const headline=s=>lang()==='en'?(s.en||s.title):(lang()==='pa'?s.pa||s.title:s.title)||s.en;
 const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined&&text!==null)n.textContent=String(text);if(cls)n.className=cls;return n;};
 const link=(href,text,cls)=>{const a=node('a',text,cls);a.href=href;return a;};
 const icons={share:'M12 16V3m-4 4 4-4 4 4M5 11v9h14v-9',bookmark:'M6 3h12v18l-6-4-6 4Z',print:'M7 8V3h10v5M7 17H3V9h18v8h-4M7 14h10v7H7Z',link:'M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2'};
 function icon(key){const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',icons[key]);svg.append(path);return svg;}
 function image(story,cls){const img=node('img',null,cls);img.src=api.image(story.image);img.alt=headline(story);img.decoding='async';img.addEventListener('error',()=>{if(!img.dataset.fallback){img.dataset.fallback='true';img.src='assets/images/news-farm.webp';}});return img;}
 function saved(){try{const ids=JSON.parse(localStorage.getItem('punjabSaved')||'[]');return Array.isArray(ids)?ids:[];}catch{return [];}}
 const notify=text=>{el('readerFeedback').textContent=text;};
 function toggleSave(story){try{let ids=saved();ids=ids.includes(story.id)?ids.filter(id=>id!==story.id):[...ids,story.id];localStorage.setItem('punjabSaved',JSON.stringify(ids));document.dispatchEvent(new CustomEvent('primez-saved-change'));updateSave();notify(ids.includes(story.id)?copy('ਖ਼ਬਰ ਸੰਭਾਲ ਲਈ ਗਈ।','खबर सेव हो गई।','Story saved.'):copy('ਖ਼ਬਰ ਹਟਾ ਦਿੱਤੀ ਗਈ।','खबर हटा दी गई।','Story removed from saved stories.'));}catch{notify(copy('ਇਸ ਬ੍ਰਾਊਜ਼ਰ ਵਿੱਚ ਖ਼ਬਰ ਸੰਭਾਲ ਨਹੀਂ ਹੋ ਸਕੀ।','इस ब्राउज़र में खबर सेव नहीं हो सकी।','This browser could not save the story.'));}}
 function updateSave(){document.querySelectorAll('[data-reader-save]').forEach(button=>{const isSaved=saved().includes(button.dataset.readerSave);button.setAttribute('aria-pressed',String(isSaved));button.setAttribute('aria-label',isSaved?copy('ਸੰਭਾਲੀ ਖ਼ਬਰ ਹਟਾਓ','सेव की खबर हटाएँ','Unsave story'):copy('ਖ਼ਬਰ ਸੰਭਾਲੋ','खबर सेव करें','Save story'));});}
 async function share(storyUrl){try{if(navigator.share)await navigator.share({url:storyUrl});else{await navigator.clipboard.writeText(storyUrl);notify(copy('ਲਿੰਕ ਕਾਪੀ ਹੋ ਗਿਆ।','लिंक कॉपी हो गया।','Link copied.'));}}catch(error){if(error.name!=='AbortError')notify(copy('ਸ਼ੇਅਰ ਕਰਨ ਲਈ ਬ੍ਰਾਊਜ਼ਰ ਤੋਂ ਲਿੰਕ ਕਾਪੀ ਕਰੋ।','शेयर करने के लिए ब्राउज़र का लिंक कॉपी करें।','Copy the page address from your browser to share.'));}}
 function category(s){const names={Agriculture:['ਖੇਤੀਬਾੜੀ','खेतीबाड़ी','Agriculture'],Education:['ਸਿੱਖਿਆ','शिक्षा','Education'],Politics:['ਸਿਆਸਤ','राजनीति','Politics'],Sports:['ਖੇਡਾਂ','खेल','Sports'],Faith:['ਆਸਥਾ ਤੇ ਸੱਭਿਆਚਾਰ','आस्था व संस्कृति','Faith & Culture'],Crime:['ਅਪਰਾਧ ਤੇ ਸੁਰੱਖਿਆ','अपराध व सुरक्षा','Crime & Safety'],Punjab:['ਪੰਜਾਬ','पंजाब','Punjab'],Business:['ਵਪਾਰ','व्यापार','Business'],Health:['ਸਿਹਤ','स्वास्थ्य','Health'],Jobs:['ਰੁਜ਼ਗਾਰ','रोज़गार','Jobs'],NRI:['ਪਰਵਾਸੀ','प्रवासी','NRI'],Entertainment:['ਮਨੋਰੰਜਨ','मनोरंजन','Entertainment'],National:['ਦੇਸ਼','देश','National'],World:['ਦੁਨੀਆ','दुनिया','World'],Weather:['ਮੌਸਮ','मौसम','Weather'],Technology:['ਤਕਨੀਕ','तकनीक','Technology']};const row=names[s.category]||names.Punjab;return copy(...row);}
 function date(story){const d=new Date(story.publish_at);if(!Number.isFinite(d.getTime()))return '';const day=window.PrimezLocaleFormatting.date(d,lang());const time=d.toLocaleTimeString('en-IN',{timeZone:'Asia/Kolkata',hour:'numeric',minute:'2-digit',hour12:true}).replace(/am/i,copy('ਸਵੇਰ','सुबह','am')).replace(/pm/i,copy('ਸ਼ਾਮ','शाम','pm'));return day+' · '+time+' IST';}
 function button(name,key,action){const b=node('button',null,'reader-icon-button');b.type='button';b.setAttribute('aria-label',name);b.title=name;if(key)b.append(icon(key));b.addEventListener('click',action);return b;}
 function articleParagraph(text){
  const source = /^(ਸਰੋਤ|Source): ([^\n]+)\n(https?:\/\/[^\s]+)$/i.exec(text);
  if (!source || !api.safeUrl(source[3])) return node('p',text);
  const paragraph=node('p',source[1]+': ');
  paragraph.append(link(source[3],source[2]));
  return paragraph;
 }
 function article(story){
  const showDistrict = story.district && story.district !== 'District unconfirmed';
  /* share the clean article URL (its page has the big photo for WhatsApp/Facebook) */const canonicalHref=(()=>{const c=(typeof document.querySelector==='function'&&document.querySelector('link[rel="canonical"]')?.href)||'';return /\/news\/[^/]+\/$/.test(c)?c:'';})();
  const storyUrl = canonicalHref || window.PrimezNewsURLs?.publicHref?.({...story,cloudId:story.id}) || location.href;
  box.className='reader-article';const header=node('div',null,'reader-article-header');
  const crumb=node('nav',null,'reader-breadcrumb');crumb.setAttribute('aria-label','Breadcrumb');crumb.append(link('./',copy('ਮੁੱਖ ਪੰਨਾ','होम','Home')),node('span','/'),link('news/',copy('ਤਾਜ਼ਾ ਖ਼ਬਰਾਂ','ताज़ा खबरें','Latest news')));if(showDistrict)crumb.append(node('span','/'),node('span',story.district));
  const tags=node('div',null,'reader-tags');tags.append(node('span',category(story)));if(showDistrict)tags.append(node('span',story.district));
  const title=node('h1',headline(story));title.id='pageHeading';const toprow=node('div',null,'reader-toprow');toprow.append(crumb,tags);header.append(toprow,title);
  // A summary identical to the headline adds no information; show it only once.
  if(story.summary&&story.summary.replace(/[\s*]+/g,'').toLowerCase()!==headline(story).replace(/[\s*]+/g,'').toLowerCase())header.append(node('p',story.summary,'reader-deck'));
  const meta=node('div',null,'reader-meta'),author=node('div',null,'reader-author'),byline=node('div');byline.append(node('strong',/^rss desk/i.test(story.author||'')?'PrimezNews Desk':(story.author||'Primez Newsroom')));if(showDistrict)byline.append(node('span',story.district));author.append(node('span','PN','reader-avatar'),byline);
  const words=String(story.body||'').trim().split(/\s+/).filter(Boolean).length;const duration=Math.max(1,Math.ceil(words/180));
  const when=node('time',date(story),'reader-date');when.dateTime=story.publish_at;const read=node('span',duration+' '+copy('ਮਿੰਟ ਪੜ੍ਹੋ','मिनट पढ़ें','min read'),'reader-duration');
  const tools=node('div',null,'reader-tools');const save=button(copy('ਖ਼ਬਰ ਸੰਭਾਲੋ','खबर सेव करें','Save story'),'bookmark',()=>toggleSave(story));save.dataset.readerSave=story.id;
  const smaller=button(copy('ਅੱਖਰ ਛੋਟੇ ਕਰੋ','अक्षर छोटे करें','Smaller text'),null,()=>adjustFont(-1));smaller.textContent='A−';const larger=button(copy('ਅੱਖਰ ਵੱਡੇ ਕਰੋ','अक्षर बड़े करें','Larger text'),null,()=>adjustFont(1));larger.textContent='A+';
  tools.append(button(copy('ਖ਼ਬਰ ਸਾਂਝੀ ਕਰੋ','खबर शेयर करें','Share article'),'share',()=>share(storyUrl)),save,button(copy('ਪ੍ਰਿੰਟ ਕਰੋ','प्रिंट करें','Print article'),'print',()=>window.print()),smaller,larger);meta.append(author,when,read,tools);box.append(header);
  const figure=node('figure',null,'reader-figure'),photo=image(story,'reader-hero-image');photo.fetchPriority='high';figure.append(photo);box.append(figure);box.append(meta);
  const body=node('div',null,'reader-body');String(story.body||'').split(/\n\s*\n/).filter(p=>p.trim()).forEach(text=>body.append(articleParagraph(text)));box.append(body);if(story.sourceUrl&&api.safeUrl(story.sourceUrl)){const source=node('p',null,'reader-deck');source.append(node('span','Curated news brief · Illustrative photograph · Source: '),link(api.safeUrl(story.sourceUrl),story.source||'Original report'));box.append(source);}
  const shareBar=node('div',null,'reader-share-bar');shareBar.append(node('strong',copy('ਇਹ ਖ਼ਬਰ ਸਾਂਝੀ ਕਰੋ','यह खबर शेयर करें','Share this story')));const url=encodeURIComponent(storyUrl);for(const [label,href]of [['WhatsApp','https://wa.me/?text='+encodeURIComponent(storyUrl+'\n\n'+headline(story))],['Facebook','https://www.facebook.com/sharer/sharer.php?u='+url],['X','https://twitter.com/intent/tweet?url='+url]]){const a=link(href,label,'reader-share-link');a.target='_blank';a.rel='noopener noreferrer';shareBar.append(a);}shareBar.append(button(copy('ਲਿੰਕ ਕਾਪੀ ਕਰੋ','लिंक कॉपी करें','Copy link'),'link',async()=>{try{await navigator.clipboard.writeText(storyUrl);notify(copy('ਲਿੰਕ ਕਾਪੀ ਹੋ ਗਿਆ।','लिंक कॉपी हो गया।','Link copied.'));}catch{notify(copy('ਬ੍ਰਾਊਜ਼ਰ ਤੋਂ ਲਿੰਕ ਕਾਪੀ ਕਰੋ।','ब्राउज़र का लिंक कॉपी करें।','Copy the page address from your browser.'));}}));box.append(shareBar);window.PrimezViews?.mount(box,story.id);document.title=headline(story)+' | PrimezNews';updateSave();
 }
 let fontSize=18;function adjustFont(step){fontSize=Math.min(24,Math.max(16,fontSize+step));box.style.setProperty('--article-font',fontSize+'px');}
 function listing(){const staticHeading=document.querySelector('h1[style*="clip:rect"]');if(staticHeading&&!box.contains(staticHeading))staticHeading.remove();box.className='reader-news-list';box.append(node('h1',copy('ਤਾਜ਼ਾ ਖ਼ਬਰਾਂ','ताज़ा खबरें','Latest news')));const grid=node('div',null,'reader-list-grid');for(const story of records){const card=node('article',null,'reader-list-card'),a=link((window.PrimezNewsURLs?window.PrimezNewsURLs.href({...story,cloudId:story.id}):'news/?story='+encodeURIComponent(story.id)));const img=image(story);img.loading='lazy';a.append(img,node('span',category(story),'reader-list-category'),node('h2',headline(story)));card.append(a,node('small',story.district+' · '+date(story)));grid.append(card);}box.append(grid);document.title=copy('ਤਾਜ਼ਾ ਖ਼ਬਰਾਂ','ताज़ा खबरें','Latest news')+' | PrimezNews';}
 function related(){const host=el('readerRelated'),items=records.filter(s=>s.id!==id).slice(0,3);host.hidden=!items.length;host.replaceChildren();if(!items.length)return;host.append(node('h2',copy('ਹੋਰ ਖ਼ਬਰਾਂ','अन्य खबरें','More news')));items.forEach((s,i)=>{const a=link((window.PrimezNewsURLs?window.PrimezNewsURLs.href({...s,cloudId:s.id}):'news/?story='+encodeURIComponent(s.id)),null,'reader-related-link');const text=node('span');text.append(node('small',category(s)),node('strong',headline(s)));a.append(node('b',String(i+1).padStart(2,'0')),text);host.append(a);});}
 function render(){
  if(!loaded)return;
  const story=(id||fallback)&&records.find(s=>id?s.id===id:s.slug===routeSlug||s.slug_aliases?.includes(routeSlug));
  if(!story&&fallback)return;
  if(!id&&!records.length&&el('staticNewsList')?.childElementCount)return;
  if(!story&&id&&!legacyStory&&box.querySelector('h1'))return;
  if(story&&window.PrimezNewsURLs&&(legacyStory||story.slug_aliases?.includes(routeSlug))&&story.slug){
   const destination=new URL(window.PrimezNewsURLs.href({...story,cloudId:story.id}),document.baseURI);
   if(destination.href!==location.href){location.replace(destination.href);return;}
  }
  box.replaceChildren();
  message.textContent='';
  if(story){article(story);}
  else if(legacyStory){
   // GitHub Pages serves the legacy query through the listing's HTTP 200 route.
   // Use a path outside the generated article slug grammar for a true 404.
   location.replace(new URL('news/_unavailable/',document.baseURI).href);
   return;
  }else{
   listing();
   if(!records.length)message.textContent=copy('ਹਾਲੇ ਕੋਈ ਖ਼ਬਰ ਪ੍ਰਕਾਸ਼ਿਤ ਨਹੀਂ ਹੋਈ।','अभी कोई खबर प्रकाशित नहीं हुई है।','No stories have been published yet.');
  }
  related();
  renderAds();
  document.dispatchEvent(new CustomEvent('primez-reader-updated'));
 }
 function renderAds(){for(const host of document.querySelectorAll('[data-reader-ad]')){const ad=ads.find(a=>a.slot===host.dataset.readerAd&&a.enabled);if(!ad||!api.safeUrl(ad.image))continue;const img=node('img');img.src=api.safeUrl(ad.image);img.alt=copy('ਇਸ਼ਤਿਹਾਰ','विज्ञापन','Advertisement');img.loading='lazy';host.replaceChildren();if(api.safeUrl(ad.href)){const a=link(api.safeUrl(ad.href));a.target='_blank';a.rel='sponsored noopener noreferrer';a.append(img);host.append(a);}else host.append(img);host.classList.add('reader-configured-ad');}}
 async function refresh(){if(refreshing)return;refreshing=true;const request=++sequence;try{if(!api?.configured)throw Error('Not configured');const rows=await api.publicStories();if(request!==sequence)return;records=Array.isArray(rows)?rows:[];loaded=true;const seed=window.PRIMEZ_SEED_STORIES?.find(s=>s.id===id);if(seed&&!records.some(s=>s.id===id))records.push({...seed,publish_at:seed.published,author:seed.source||'PrimezNews'});render();}catch{if(box.childNodes.length)return;message.textContent=copy('ਖ਼ਬਰਾਂ ਲੋਡ ਨਹੀਂ ਹੋਈਆਂ। ਕਿਰਪਾ ਕਰਕੇ ਮੁੜ ਕੋਸ਼ਿਸ਼ ਕਰੋ।','खबरें लोड नहीं हुईं। फिर कोशिश करें।','News could not be loaded. Please try again shortly.');}finally{refreshing=false;}}
 window.PrimezReader={stories:()=>records,headline};document.addEventListener('primez-language-change',render);document.addEventListener('primez-saved-change',updateSave);
 if(api?.configured)(async()=>{try{const result=await api.db().from('advertisements').select('*').eq('enabled',true);if(result.error)throw result.error;ads=result.data||[];renderAds();}catch{/* Labelled sample placements remain until an enabled ad is configured. */}})();
 if(document.documentElement?.dataset.storyId && box.childNodes?.length)window.PrimezViews?.mount(box,id);
 refresh();setInterval(()=>{if(!document.hidden)refresh();},60000);
})();
