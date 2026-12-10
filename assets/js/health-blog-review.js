(() => {
  const byId = id => document.getElementById(id);
  const library = byId('healthReviews');
  const list = byId('healthReviewList');
  const message = byId('healthReviewMessage');
  const queue = () => window.PrimezAPI.db().from('health_blog_reviews');
  const element = (tag, text) => {
    const item = document.createElement(tag);
    item.textContent = text;
    return item;
  };
  let rows = [];
  const opener = byId('openHealthReviews');
  const badge = element('em', '');
  badge.className = 'ad-count';
  badge.hidden = true;
  opener?.append(badge);
  let active = false;
  let request = 0;
  function updateCount(count) {
    badge.textContent = String(count);
    badge.hidden = !count;
  }
  const filters = [...document.querySelectorAll('[data-filter]')];
  let selected = location.hash === '#drafts' ? 'draft' : 'all';
  let publicPosts = null;
  let editing = false;
  function action(label, handler) {
    const button = element('button', label);
    button.type = 'button';
    button.className = 'btn';
    button.onclick = handler;
    return button;
  }
  function iconAction(label, name, handler) {
    const button = action('', handler);
    button.classList.add('blog-icon-button', 'blog-icon-' + name);
    button.setAttribute('aria-label', label);
    button.title = label;
    let icon;
    if (name === 'edit') {
      icon = element('span', '');
      icon.className = 'ic ic-edit';
    } else {
      const ns = 'http://www.w3.org/2000/svg';
      icon = document.createElementNS(ns, 'svg');
      icon.setAttribute('viewBox', '0 0 24 24');
      const path = document.createElementNS(ns, 'path');
      path.setAttribute('d', 'M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5');
      icon.append(path);
    }
    icon.setAttribute('aria-hidden', 'true');
    button.append(icon);
    return button;
  }
  function englishWords(post) {
    return post.body.flatMap(block => Object.entries(block).filter(([key]) => key !== 'h2').flatMap(([,v]) => Array.isArray(v) ? v : [v])).reduce((n,v) => n + (v.en || '').trim().split(/\s+/).filter(Boolean).length,0);
  }
  function publishProblem(post) {
    if (englishWords(post) < 800) return 'The English article body needs at least 800 words before publication.';
    return '';
  }
  const liveNote = 'Published. The page goes live on the website within about 15 minutes (next website export).';
  function same(a, b) {
    if (a === b) return true;
    if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length && keys.every(k => same(a[k], b[k]));
  }
  const noticeKey = 'primez-health-publish-notices';
  let notices = [];
  try { notices = JSON.parse(sessionStorage.getItem(noticeKey) || '[]'); } catch {}
  let confirming = false;
  function rememberNotices() {
    try { sessionStorage.setItem(noticeKey, JSON.stringify(notices)); } catch {}
  }
  function articlePath(slug) {
    return '/health-blog/' + encodeURIComponent(slug) + '/';
  }
  function liveArticleLink(slug, label = 'Live now') {
    const link = element('a', label);
    link.href = articlePath(slug);
    link.target = '_blank';
    link.rel = 'noopener';
    link.className = 'btn blog-live-link';
    return link;
  }
  async function confirmPublished(manifest, tags) {
    if (!manifest || !notices.length || confirming) return;
    const matches = notices.map(post => {
      const live = manifest.get(post.slug);
      if (!live) return null;
      const {first_public_date, image: oldImage, ...content} = live;
      const {image, ...expected} = post;
      if (!same(content, expected)) return null;
      return {post, coverOnly: oldImage !== image};
    }).filter(Boolean);
    const match = matches.find(candidate => !candidate.coverOnly) || matches[0];
    if (!match) return;
    const {post, coverOnly} = match;
    confirming = true;
    let opened = false;
    try {
      const path = articlePath(post.slug);
      const response = await fetch(path, { method: 'HEAD', cache: 'no-store' });
      if (!response.ok || new URL(response.url, location.href).pathname !== path) return;
      if (coverOnly) {
        const {data, error} = await window.PrimezAPI.db().rpc('live_health_blog_covers', {blog_slugs:[post.slug]});
        if (error || !data?.some(row => row.slug === post.slug && row.image === post.image)) return;
        const cover = new Image();
        cover.src = post.image;
        await cover.decode();
      }
      if (!notices.includes(post)) return;
      const lang = byId('healthReviewLanguage').value;
      const dialog = element('dialog', '');
      dialog.setAttribute('aria-labelledby', 'healthPublishNoticeTitle');
      dialog.style.cssText = 'width:min(420px,calc(100% - 32px));padding:24px;border:1px solid #dbe3ef;border-radius:14px;color:#17233a';
      const title = element('h2', coverOnly ? 'Cover updated live' : 'Blog published');
      title.id = 'healthPublishNoticeTitle';
      const category = tags[post.tag]?.[lang] || tags[post.tag]?.en || post.tag || 'Not set';
      const country = post.target_country?.trim() || 'Not set';
      const link = liveArticleLink(post.slug);
      const close = action('Done', () => dialog.close());
      dialog.append(title, element('p', post.title[lang] || post.title.en),
        element('p', 'Category: ' + category), element('p', 'Target country: ' + country), link, close);
      dialog.addEventListener('close', () => {
        dialog.remove();
        confirming = false;
        void confirmPublished(manifest, tags);
      }, {once:true});
      document.body.append(dialog);
      dialog.showModal();
      opened = true;
      notices = notices.filter(candidate => candidate !== post);
      rememberNotices();
    } catch {
      // A public check that fails is retried on the next refresh.
    } finally {
      if (!opened) confirming = false;
    }
  }
  async function save(row, changes, button) {
    button.disabled = true;
    try {
      const livePost = publicPosts?.get(row.post.slug);
      const liveCoverChanged = row.status === 'approved' && livePost && changes.post &&
        changes.post.image !== livePost.image && /^https:\/\//.test(changes.post.image || '');
      const result = liveCoverChanged
        ? await window.PrimezAPI.db().rpc('save_live_health_blog_cover', {
          blog_slot: row.slot, expected_revision: row.revision, updated_post: changes.post,
          published_date: livePost.first_public_date || row.first_public_date || livePost.date
        })
        : await queue().update(changes).eq('slot',row.slot).eq('revision',row.revision).select('slot').single();
      if (liveCoverChanged && !result.error && result.data !== row.slot) {
        throw new Error('This blog changed in another session. Reopen it before retrying.');
      }
      if (result.error) throw new Error(result.error.code === 'PGRST116' ? 'This blog changed in another session. Reopen the library before retrying.' : result.error.message);
      const post = changes.post || row.post;
      if (changes.status === 'approved' || (row.status === 'approved' && changes.post)) {
        const live = publicPosts?.get(post.slug);
        const {first_public_date, ...content} = live || {};
        if (!live || !same(content, post)) {
          notices = notices.filter(candidate => candidate.slug !== post.slug);
          notices.push(structuredClone(post));
          rememberNotices();
        }
      } else if (changes.status) {
        notices = notices.filter(candidate => candidate.slug !== post.slug);
        rememberNotices();
      }
      editing = false;
      await refresh(true);
      if (!message.dataset.failed) message.textContent = liveCoverChanged
        ? 'Cover saved. Checking the live update. Other changes go live after website export.'
        : 'Saved. Approved changes and removals go live after the website export.';
    } catch (error) { message.textContent = error.message; }
    finally { button.disabled = false; }
  }
  function renderPreview(post, lang) {
    const article = element('article', '');
    article.className = 'blog-reading';
    article.lang = lang;
    const intro = element('header', '');
    intro.className = 'blog-reading-intro';
    const text = element('div', '');
    text.append(element('h2', post.title[lang]), element('p', post.excerpt[lang]), element('small', post.author[lang]));
    intro.append(text);
    const cover = window.PrimezAPI.safeUrl(post.image) ||
      (/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(post.image || '') ? '/assets/images/' + post.image + '.webp' : '');
    if (cover) {
      const image = document.createElement('img');
      image.src = cover;
      image.alt = '';
      image.loading = 'lazy';
      intro.append(image);
    }
    article.append(intro);
    const labels = {
      en: ['Key points', 'Frequently asked questions'],
      pa: ['ਮੁੱਖ ਨੁਕਤੇ', 'ਅਕਸਰ ਪੁੱਛੇ ਜਾਂਦੇ ਸਵਾਲ'],
      hi: ['मुख्य बिंदु', 'अक्सर पूछे जाने वाले सवाल']
    }[lang];
    function addList(parent, values, ordered = false) {
      const list = element(ordered ? 'ol' : 'ul', '');
      list.append(...values.map(value => element('li', value[lang])));
      parent.append(list);
    }
    if (post.points.length) {
      const points = element('section', '');
      points.className = 'blog-reading-points';
      points.append(element('h3', labels[0]));
      addList(points, post.points);
      article.append(points);
    }
    for (const block of post.body) {
      for (const [kind, value] of Object.entries(block)) {
        if (Array.isArray(value)) addList(article, value, kind === 'ol');
        else {
          const node = element(kind === 'h2' ? 'h3' : 'p', value[lang]);
          if (kind === 'tip') node.className = 'blog-reading-tip';
          article.append(node);
        }
      }
    }
    if (post.faq?.length) {
      const faq = element('section', '');
      faq.className = 'blog-reading-faq';
      faq.append(element('h3', labels[1]));
      const entries = element('dl', '');
      for (const { q, a } of post.faq) entries.append(element('dt', q[lang]), element('dd', a[lang]));
      faq.append(entries);
      article.append(faq);
    }
    return article;
  }

  function show(row, edit = false) {
    const lang = byId('healthReviewLanguage').value;
    const post = structuredClone(row.post);
    const card = element('div', '');
    card.className = 'blog-entry';
    const entry = document.createElement('details');
    card.append(entry);
    entry.open = edit;
    entry.append(element('summary', post.title[lang]));
    const live = publicPosts?.get(post.slug);
    const state = {draft:'Awaiting review',rejected:'Rejected',approved:'Approved',deleted:'Deleted'}[row.status];
    let status = state;
    if (publicPosts === null) status += ' · Live status unavailable';
    else if (live) {
      const {first_public_date, ...content} = live;
      status = row.status === 'deleted' ? 'Removal queued' : same(content, post) ? 'Published' : 'Published · changes queued';
      const date = first_public_date || row.first_public_date;
      if (date) status += ' · Publication date: ' + date;
      const label = status === 'Published' ? 'Live now' : 'View current live article';
      entry.append(liveArticleLink(post.slug, label));
    } else if (row.status === 'approved') status += ' · Publication queued';
    entry.querySelector('summary').append(element('small',status));
    if (!live && row.received_at) {
      entry.append(element('small', 'Received: ' + new Date(row.received_at).toLocaleString('en-IN', {timeZone:'Asia/Kolkata'}) + ' IST'));
    }
    const form = document.createElement('form');
    const articleFields = document.createElement('div');
    const publishFields = document.createElement('div');
    let fields = form;
    let chosenFile;
    let previewUrl;
    if (edit) {
      const cover = element('fieldset', '');
      cover.className = 'blog-cover';
      cover.append(element('legend', 'Cover image'));
      const image = document.createElement('img');
      image.alt = 'Blog cover preview';
      const note = element('p', '');
      const file = document.createElement('input');
      file.type = 'file';
      file.accept = 'image/jpeg,image/png,image/webp';
      file.setAttribute('aria-label', 'Upload cover image');
      function updateCover() {
        const value = post.image || '';
        const url = previewUrl || (value.startsWith('https://') ? value : value ? 'assets/images/' + value + '.webp' : '');
        image.hidden = !url;
        if (url) image.src = url;
        else image.removeAttribute('src');
        note.textContent = url ? 'JPG, PNG or WebP. The cover is used for social sharing.' : 'No custom cover. The public blog uses the default Health & Beauty image.';
      }
      function clearPreview() {
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        previewUrl = undefined;
      }
      file.onchange = () => {
        const next = file.files[0];
        if (!next) return;
        if (!['image/jpeg','image/png','image/webp'].includes(next.type) || next.size > 15 * 1024 * 1024) {
          message.textContent = 'Choose a JPG, PNG or WebP image up to 15 MB.';
          file.value = '';
          return;
        }
        clearPreview();
        chosenFile = next;
        previewUrl = URL.createObjectURL(next);
        updateCover();
      };
      const remove = action('Remove image', () => {
        clearPreview();
        chosenFile = undefined;
        post.image = '';
        file.value = '';
        updateCover();
      });
      cover.append(image, file, remove, note);
      updateCover();
      form.append(cover);
      entry.addEventListener('blog-cover-close', clearPreview, {once:true});
    }
    function field(label, value, minimum = 3) {
      const wrap = element('label',label);
      const input = element('textarea','');
      input.required = true; input.minLength = minimum;
      input.rows = value[lang].length > 150 ? 5 : 2;
      input.style.cssText = 'width:100%;display:block;margin:4px 0 12px';
      input.value = value[lang];
      input.oninput = () => { value[lang] = input.value.trim(); const script = {en:/[A-Za-z]/,pa:/[ਁ-੿]/,hi:/[ऀ-ॿ]/}[lang]; input.setCustomValidity(value[lang].length >= minimum && script.test(value[lang]) ? '' : 'Enter complete text in the selected language.'); };
      wrap.append(input); fields.append(wrap);
    }
    if (edit) {
      field('Title', post.title, 8);
      field('Summary', post.excerpt, 8);
      field('Author', post.author);
      const countryLabel = element('label', 'Target country');
      const country = element('input', '');
      country.type = 'text';
      country.maxLength = 80;
      country.value = post.target_country || '';
      country.oninput = () => {
        const value = country.value.trim();
        if (value) post.target_country = value;
        else delete post.target_country;
      };
      countryLabel.append(country);
      fields.append(countryLabel);
      fields = articleFields;
      post.points.forEach((value, index) => field('Key point ' + (index + 1), value, 8));
      for (const block of post.body) for (const [kind, value] of Object.entries(block)) {
        if (Array.isArray(value)) value.forEach(item => field('List item', item));
        else field(({p:'Paragraph', h2:'Heading', tip:'Tip'})[kind] || kind, value);
      }
      for (const faq of post.faq || []) { field('Question', faq.q, 8); field('Answer', faq.a, 8); }
      entry.append(form);
      const button = action(row.status === 'approved' ? 'Save and publish changes' : 'Save draft changes', async () => {
        if (!form.reportValidity()) return;
        if (row.status === 'draft' || (row.status === 'approved' && !live && !row.first_public_date)) {
          const problem = publishProblem(post);
          if (problem) {message.textContent = problem; return;}
        }
        button.disabled = true;
        try {
          if (chosenFile) {
            post.image = await window.PrimezAPI.upload(chosenFile);
            chosenFile = undefined;
          }
          await save(row,{post},button);
          if (!editing) entry.dispatchEvent(new Event('blog-cover-close'));
        } catch (error) { message.textContent = error.message; }
        finally { button.disabled = false; }
      });
      const cancel = action('Cancel',() => {entry.dispatchEvent(new Event('blog-cover-close'));editing = false;render();});
      const detailsFields = document.createElement('div');
      detailsFields.append(...form.children);
      if (row.status === 'approved') {
        publishFields.append(element('p', 'This blog is approved. Use "Save and publish changes" below to update the live page.'));
      } else {
        publishFields.append(element('p', 'Check the details and article, then publish. The page goes live on the website within about 15 minutes.'));
        const publishNow = action('🚀 Publish live', async () => {
          if (!form.reportValidity()) return;
          const problem = publishProblem(post);
          if (problem) {message.textContent = problem; return;}
          if (!confirm('Publish "' + (post.title.en || post.title[lang]) + '" on the website?')) return;
          publishNow.disabled = true;
          try {
            if (chosenFile) {
              post.image = await window.PrimezAPI.upload(chosenFile);
              chosenFile = undefined;
            }
            await save(row, {post, status:'approved'}, publishNow);
            if (!message.dataset.failed) message.textContent = liveNote;
            entry.dispatchEvent(new Event('blog-cover-close'));
          } catch (error) { message.textContent = error.message; }
          finally { publishNow.disabled = false; }
        });
        publishNow.classList.add('blog-publish-live');
        publishFields.append(publishNow);
      }
      const steps = element('nav', '');
      steps.className = 'blog-steps';
      steps.setAttribute('aria-label','Edit blog');
      const panes = [detailsFields, articleFields, publishFields];
      function selectStep(index) {
        panes.forEach((pane,i) => {pane.hidden = i !== index; steps.children[i].setAttribute('aria-pressed',String(i === index));});
      }
      ['Details','Article','Publish'].forEach((label,i) => steps.append(action(label, () => selectStep(i))));
      entry.classList.add('blog-editing');
      entry.insertBefore(steps, form);
      form.append(...panes);
      form.addEventListener('invalid', event => {
        const index = panes.findIndex(pane => pane.contains(event.target));
        if (index >= 0 && panes[index].hidden) selectStep(index);
      }, true);
      const footer = element('div', '');
      footer.className = 'blog-actions';
      footer.append(cancel,button);
      entry.append(footer);
      selectStep(0);
    } else {
      entry.append(renderPreview(post, lang));
      if (row.status === 'deleted') return card;
      const toolbar = element('div', '');
      toolbar.className = 'blog-entry-toolbar';
      const editButton = iconAction('Edit blog in ' + lang.toUpperCase(), 'edit', () => {
        editing = true;
        render();
        list.replaceChildren(show(row, true));
        list.querySelector('summary').focus();
      });
      const deleteButton = iconAction('Delete blog', 'delete', () => {
        if (confirm('Delete this blog and remove its public article on the next export?')) {
          save(row, {status:'deleted'}, deleteButton);
        }
      });
      toolbar.append(editButton, deleteButton);
      if (row.status === 'draft' || row.status === 'rejected') {
        const publishNow = action('🚀 Publish live', async () => {
          const problem = publishProblem(post);
          if (problem) {message.textContent = problem; return;}
          if (!confirm('Publish "' + (post.title.en || post.title[lang]) + '" on the website?')) return;
          await save(row, {status:'approved'}, publishNow);
          if (!message.dataset.failed) message.textContent = liveNote;
        });
        publishNow.classList.add('blog-publish-live');
        toolbar.prepend(publishNow);
      }
      card.append(toolbar);
      for (const [status,label] of [['rejected','Reject']]) {
        if (row.status !== 'draft' && !(row.status === 'rejected' && status === 'approved')) continue;
        const button = action(label, () => save(row, {status}, button));
        entry.append(button);
      }
    }
    return card;
  }
  const requested = new URLSearchParams(location.search);
  const requestedBlog = requested.get('blog');
  const requestedLanguage = requested.get('lang');
  if (library && ['en', 'pa', 'hi'].includes(requestedLanguage)) byId('healthReviewLanguage').value = requestedLanguage;

  function render() {
    byId('healthReviewLanguage').disabled = editing;
    for (const tab of filters) {tab.disabled = editing; tab.setAttribute('aria-pressed', String(tab.dataset.filter === selected));}
    if (editing) return;
    const visible = rows.filter(r => selected === 'all' ? r.status !== 'deleted' : r.status === selected);
    visible.sort((a,b) => b.post.date.localeCompare(a.post.date) || b.slot.localeCompare(a.slot));
    if (selected === 'all' && requestedBlog) {
      visible.sort((a,b) => Number(b.post.slug === requestedBlog) - Number(a.post.slug === requestedBlog));
    }
    list.replaceChildren(...visible.map(row => {
      const card = show(row);
      if (selected === 'all' && row.post.slug === requestedBlog) card.querySelector('details').open = true;
      return card;
    }));
    if (!list.children.length) list.append(element('p','No blogs in this view.'));
  }
  for (const tab of filters) tab.onclick = () => {
    selected = tab.dataset.filter;
    history.replaceState(null,'',selected === 'draft' ? '#drafts' : '#all');
    render();
  };
  if (library) byId('healthReviewLanguage').onchange = render;
  async function refresh(force = false) {
    if (!active || document.hidden) return;
    const id = ++request;
    try {
      if (!library) {
        const {count,error} = await queue().select('slot',{head:true,count:'exact'}).eq('status','draft');
        if (error) throw error;
        if (id === request) updateCount(count);
        return;
      }
      if (editing) return;
      const data = [];
      for (let start = 0;; start += 100) {
        const page = await queue().select('slot,post,status,received_at,first_public_date,revision').order('slot',{ascending:false}).range(start,start+99);
        if (page.error) throw page.error;
        data.push(...page.data);
        if (page.data.length < 100) break;
      }
      let manifest = null;
      let tags = {};
      try {
        const response = await fetch('/data/health-blog.json',{cache:'no-store'});
        if (response.ok) {
          const published = await response.json();
          manifest = new Map(published.posts.map(p => [p.slug,p]));
          tags = published.tags || {};
        }
      } catch {}
      if (id !== request || editing) return;
      const changed = JSON.stringify(data) !== JSON.stringify(rows) ||
          !same(publicPosts && Object.fromEntries(publicPosts),manifest && Object.fromEntries(manifest));
      rows = data; publicPosts = manifest;
      void confirmPublished(manifest, tags);
      updateCount(rows.filter(r => r.status === 'draft').length);
      if (force || changed || message.dataset.failed) render();
      delete message.dataset.failed;
      message.textContent = '';
    } catch (error) {
      if (id !== request) return;
      badge.hidden = true;
      if (!message) return;
      message.dataset.failed = 'true';
      message.textContent = error.message;
    }
  }
  if (library) {
    async function loadLibrary(){
      try {
        const db = window.PrimezAPI.db();
        const {data,error} = await db.auth.getUser();
        if (error || !data.user) { message.textContent = 'Sign in to your newsroom account to view blogs.'; return; }
        const membership = await db.from('newsroom_editors').select('user_id').eq('user_id',data.user.id).maybeSingle();
        if (membership.error) throw membership.error;
        if (!membership.data) {
          const admin = await db.rpc('is_super_admin');
          if (admin.error || !admin.data) throw new Error('Newsroom administrator access required.');
        }
        active = true;
        await refresh(true);
      } catch(error) {message.textContent = error.message;}
    }
    loadLibrary();
  } else {
    document.addEventListener('primez-admin-stories', () => {
      if (location.hash === '#blog-drafts') { location.replace('admin-blogs.html#drafts'); return; }
      active = true; refresh();
    },{once:true});
  }
  document.addEventListener('visibilitychange', () => refresh());
  window.setInterval(() => refresh(), 60000);
})();
