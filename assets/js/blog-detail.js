/* Blog detail layout enhancement; real existing content and shared shell remain. */
(function(){
 'use strict';
 const main=document.querySelector('main.bl-post.bl-v2');if(!main)return;
 const article=main.querySelector('.bl-article'),side=main.querySelector('.topic-side');if(!article||!side)return;
 const share=article.querySelector('.bl-share'),toc=article.querySelector('.bl-toc'),related=article.querySelector('.bl-related'),points=article.querySelector('.bl-points');
 const pick=(pa,hi,en)=>({pa,hi,en}[document.documentElement.lang]||en);
 const labels=(el,pa,hi,en)=>{el.replaceChildren();for(const [l,t] of Object.entries({pa,hi,en})){const span=document.createElement('span');span.dataset.frameLang=l;span.textContent=t;el.append(span);}};
 if(share){
   const url=document.querySelector('link[rel=canonical]')?.href||location.href;share.dataset.url=url;
   const name=share.querySelector(':scope > span');if(name)labels(name,'ਇਹ ਲੇਖ ਸਾਂਝਾ ਕਰੋ','यह लेख शेयर करें','Share this article');
   for(const [cls,icon,label,base] of [['wa','WA','WhatsApp','https://wa.me/?text='],['fb','f','Facebook','https://www.facebook.com/sharer/sharer.php?u='],['x','X','X','https://twitter.com/intent/tweet?url=']]){const a=share.querySelector('a.'+cls);if(a){a.textContent=icon;a.setAttribute('aria-label',label);a.title=label;a.href=base+encodeURIComponent(url);}}
   const copy=share.querySelector('.bl-copy');if(copy){copy.setAttribute('aria-label',pick('ਲਿੰਕ ਕਾਪੀ ਕਰੋ','लिंक कॉपी करें','Copy link'));copy.title=copy.getAttribute('aria-label');copy.textContent='↗';}
   if(!share.querySelector('.in')){const a=document.createElement('a');a.className='in';a.href='https://www.linkedin.com/sharing/share-offsite/?url='+encodeURIComponent(url);a.target='_blank';a.rel='noopener noreferrer';a.textContent='in';a.setAttribute('aria-label','LinkedIn');a.title='LinkedIn';share.insertBefore(a,copy||null);}
   const marker=document.createComment('article-share-position');share.before(marker);
   const mq=matchMedia('(min-width:901px)');
   const sync=()=>{if(mq.matches){side.prepend(share);if(toc)share.after(toc);if(related)(toc||share).after(related);}else{marker.after(share);if(toc&&points)points.after(toc);if(related)side.prepend(related);}};
   sync();if(mq.addEventListener)mq.addEventListener('change',sync);else mq.addListener(sync);
 }
 if(related){const h=related.querySelector('h2');if(h)labels(h,'ਸਬੰਧਤ ਲੇਖ','संबंधित लेख','Related articles');}
 const cta=side.querySelector('.bl-wa');if(cta){const h=cta.querySelector('h2'),p=cta.querySelector('p'),a=cta.querySelector('a');if(h)labels(h,'ਹੋਰ ਸਿਹਤ ਗਾਈਡਾਂ','और स्वास्थ्य गाइड','Explore more health guides');if(p)labels(p,'ਸਿਹਤ, ਖੁਰਾਕ ਅਤੇ ਜੀਵਨ ਸ਼ੈਲੀ ਬਾਰੇ ਹੋਰ ਲੇਖ ਪੜ੍ਹੋ।','स्वास्थ्य, आहार और जीवनशैली पर और लेख पढ़ें।','Read practical guides on health, nutrition and everyday wellbeing.');if(a){a.href='/health-blog/';labels(a,'ਸਾਰੇ ਬਲੌਗ ਵੇਖੋ →','सभी ब्लॉग देखें →','View all blogs →');}}
 if(toc){const details=toc.querySelector('details');if(details)details.open=true;const summary=toc.querySelector('summary');if(summary)labels(summary,'ਇਸ ਲੇਖ ਵਿੱਚ','इस लेख में','In this article');const sections=[...toc.querySelectorAll('a[href*="#"]')].map(a=>({a,h:document.getElementById(a.hash.slice(1))})).filter(x=>x.h);for(const {a,h} of sections)a.setAttribute('href',location.pathname+'#'+h.id);let scheduled=false;const highlight=()=>{scheduled=false;let active=sections[0];for(const x of sections)if(x.h.getBoundingClientRect().top<=150)active=x;for(const x of sections){if(x===active)x.a.setAttribute('aria-current','location');else x.a.removeAttribute('aria-current');}};window.addEventListener('scroll',()=>{if(!scheduled){scheduled=true;requestAnimationFrame(highlight);}},{passive:true});highlight();}
 for(const t of main.querySelectorAll('.bl-body table')){let w=t.parentElement;if(w.tagName!=='DIV'){w=document.createElement('div');t.before(w);w.append(t);}w.classList.add('bl-table-scroll');w.tabIndex=0;w.setAttribute('role','region');w.setAttribute('aria-label',pick('ਸਾਰਣੀ','तालिका','Article table'));}
})();