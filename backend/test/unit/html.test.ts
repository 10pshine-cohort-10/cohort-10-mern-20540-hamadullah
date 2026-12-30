import { expect } from 'chai';
import { escapeLikePattern, htmlToText, sanitizeNoteHtml } from '../../src/utils/html';

describe('html utilities', () => {
  describe('sanitizeNoteHtml', () => {
    it('keeps every format the editor produces', () => {
      const html =
        '<h1>Title</h1><h2>Sub</h2><h3>Small</h3>' +
        '<p><strong>bold</strong> <em>italic</em> <u>under</u> <s>strike</s> <code>x</code></p>' +
        '<ul><li>one</li></ul><ol start="3"><li>three</li></ol>' +
        '<blockquote><p>quote</p></blockquote><pre><code>let a = 1;</code></pre><hr><p>a<br>b</p>';

      expect(sanitizeNoteHtml(html)).to.equal(
        '<h1>Title</h1><h2>Sub</h2><h3>Small</h3>' +
          '<p><strong>bold</strong> <em>italic</em> <u>under</u> <s>strike</s> <code>x</code></p>' +
          '<ul><li>one</li></ul><ol start="3"><li>three</li></ol>' +
          '<blockquote><p>quote</p></blockquote><pre><code>let a = 1;</code></pre><hr /><p>a<br />b</p>',
      );
    });

    it('removes script and style tags together with their contents', () => {
      expect(
        sanitizeNoteHtml('<p>hi</p><script>alert(1)</script><style>p{color:red}</style>'),
      ).to.equal('<p>hi</p>');
    });

    it('removes event handler attributes', () => {
      expect(sanitizeNoteHtml('<p onclick="alert(1)" onmouseover="x()">hi</p>')).to.equal(
        '<p>hi</p>',
      );
    });

    it('removes tags that can run code or load content, keeping harmless text', () => {
      const html =
        '<img src=x onerror="alert(1)"><iframe src="https://evil.example"></iframe>' +
        '<svg onload="alert(1)"><circle /></svg><object data="x"></object>' +
        '<form action="/steal"><input name="p"></form><div>kept text</div>';

      expect(sanitizeNoteHtml(html)).to.equal('kept text');
    });

    it('removes style and class attributes', () => {
      expect(sanitizeNoteHtml('<p style="position:fixed" class="x">hi</p>')).to.equal('<p>hi</p>');
    });

    it('removes javascript: links, including disguised ones', () => {
      const attacks = [
        'javascript:alert(1)',
        'JaVaScRiPt:alert(1)',
        ' javascript:alert(1)',
        'java&#x09;script:alert(1)',
        '&#106;avascript:alert(1)',
        'data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==',
        'vbscript:msgbox(1)',
      ];
      for (const href of attacks) {
        const cleaned = sanitizeNoteHtml(`<a href="${href}">click</a>`);
        expect(cleaned, href).to.not.match(/href=/i);
        expect(cleaned, href).to.include('click');
      }
    });

    it('rejects protocol-relative links', () => {
      expect(sanitizeNoteHtml('<a href="//evil.example">x</a>')).to.not.include('href');
    });

    it('keeps http, https and mailto links and makes them open safely in a new tab', () => {
      for (const href of ['https://example.com/a?b=1', 'http://example.com', 'mailto:a@b.co']) {
        expect(sanitizeNoteHtml(`<a href="${href}" target="_self" rel="opener">x</a>`)).to.equal(
          `<a href="${href.replace('&', '&amp;')}" target="_blank" rel="noopener noreferrer nofollow">x</a>`,
        );
      }
    });

    it('escapes stray angle brackets in text', () => {
      expect(sanitizeNoteHtml('<p>1 < 2 && 3 > 2</p>')).to.equal(
        '<p>1 &lt; 2 &amp;&amp; 3 &gt; 2</p>',
      );
    });

    it('returns an empty string for empty content', () => {
      expect(sanitizeNoteHtml('')).to.equal('');
    });
  });

  describe('htmlToText', () => {
    it('returns only the visible words, not tag names or attributes', () => {
      const text = htmlToText(
        '<p><strong>Buy</strong> milk</p><a href="https://shop.example" rel="nofollow">shop</a>',
      );

      expect(text).to.equal('Buy milk shop');
      expect(text).to.not.include('strong');
      expect(text).to.not.include('href');
    });

    it('separates blocks with a space', () => {
      expect(htmlToText('<h1>Plan</h1><ul><li>one</li><li>two</li></ul><p>a<br>b</p>')).to.equal(
        'Plan one two a b',
      );
    });

    it('decodes entities and collapses whitespace', () => {
      expect(htmlToText('<p>Tom &amp; Jerry&nbsp;&lt;3   \n  ok</p>')).to.equal(
        'Tom & Jerry <3 ok',
      );
    });

    it('returns an empty string for empty HTML', () => {
      expect(htmlToText('')).to.equal('');
      expect(htmlToText('<p></p>')).to.equal('');
    });
  });

  describe('escapeLikePattern', () => {
    it('escapes %, _ and backslash so they match literally', () => {
      expect(escapeLikePattern('50% off_now\\')).to.equal('50\\% off\\_now\\\\');
    });

    it('leaves normal text unchanged', () => {
      expect(escapeLikePattern('hello world')).to.equal('hello world');
    });
  });
});
