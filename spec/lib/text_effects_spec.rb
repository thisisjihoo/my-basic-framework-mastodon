# frozen_string_literal: true

require 'rails_helper'

# 커뮤 서버: 게시물 텍스트 효과
RSpec.describe TextEffects do
  def render_effects(text, **options)
    TextFormatter.new(text, text_effects: true, **options).to_s
  end

  describe '한 줄 효과' do
    it '굵게, 기울임, 밑줄, 취소선, 코드를 태그로 바꾼다' do
      expect(render_effects('**굵게** *기울임* __밑줄__ ~~~취소선~~~ `코드`'))
        .to eq '<p><strong>굵게</strong> <em>기울임</em> <u>밑줄</u> <del>취소선</del> <code>코드</code></p>'
    end

    it '효과를 겹쳐 쓸 수 있다' do
      expect(render_effects('**굵게 안의 *기울임***')).to eq '<p><strong>굵게 안의 <em>기울임</em></strong></p>'
      expect(render_effects('__~~~밑줄 취소선~~~__')).to eq '<p><u><del>밑줄 취소선</del></u></p>'
      expect(render_effects('***굵게 기울임***')).to eq '<p><strong><em>굵게 기울임</em></strong></p>'
    end

    it '엇갈린 표시는 태그가 엇갈리지 않게 그대로 둔다' do
      expect(render_effects('**a *b** c*')).to eq '<p><strong>a *b</strong> c*</p>'
      expect(render_effects('*a **b* c**')).to eq '<p>*a <strong>b* c</strong></p>'
      expect(render_effects('__a ~~~b__ c~~~')).to eq '<p><u>a ~~~b</u> c~~~</p>'
    end

    it '엇갈린 표시 뒤의 정상적인 효과는 살린다' do
      expect(render_effects('**x *y** *z*')).to eq '<p><strong>x *y</strong> <em>z</em></p>'
    end

    it '물결 1·2개는 취소선이 아니다' do
      expect(render_effects('안녕~~ 잘 가~~')).to eq '<p>안녕~~ 잘 가~~</p>'
      expect(render_effects('~~두 개~~ ~한 개~')).to eq '<p>~~두 개~~ ~한 개~</p>'
      expect(render_effects('~~~~네 개~~~~')).to eq '<p>~~~~네 개~~~~</p>'
    end

    it '기호 안쪽에 공백이 있으면 그대로 둔다' do
      expect(render_effects('2 * 3 * 4')).to eq '<p>2 * 3 * 4</p>'
      expect(render_effects('** 굵게 아님 **')).to eq '<p>** 굵게 아님 **</p>'
    end

    it '짝이 없거나 줄을 넘으면 그대로 둔다' do
      expect(render_effects('*혼자')).to eq '<p>*혼자</p>'
      expect(render_effects("**첫 줄\n둘째 줄**")).to eq '<p>**첫 줄<br />둘째 줄**</p>'
    end

    it '코드 안에서는 다른 효과를 쓰지 않는다' do
      expect(render_effects('`**그대로**`')).to eq '<p><code>**그대로**</code></p>'
    end

    it 'HTML은 이스케이프된 채로 둔다' do
      expect(render_effects('**<script>alert(1)</script>**'))
        .to eq '<p><strong>&lt;script&gt;alert(1)&lt;/script&gt;</strong></p>'
      expect(render_effects('`<b>`')).to eq '<p><code>&lt;b&gt;</code></p>'
    end
  end

  describe '글자 색·배경색' do
    it '색과 배경색을 data 속성이 붙은 span으로 바꾼다(style은 쓰지 않음)' do
      expect(render_effects('[color=#E74C3C]빨강[/color] [bg=#ff0]노랑[/bg]'))
        .to eq '<p><span class="fx-color" data-fx-color="#e74c3c">빨강</span> <span class="fx-bg" data-fx-bg="#ff0">노랑</span></p>'
    end

    it '색과 다른 효과를 겹쳐 쓸 수 있다' do
      expect(render_effects('[color=#123abc]**굵은 [bg=#fff]색**[/bg][/color]'))
        .to eq '<p><span class="fx-color" data-fx-color="#123abc">**굵은 <span class="fx-bg" data-fx-bg="#fff">색**</span></span></p>'
      expect(render_effects('**[color=#f00]굵은 빨강[/color]**'))
        .to eq '<p><strong><span class="fx-color" data-fx-color="#f00">굵은 빨강</span></strong></p>'
    end

    it '16진수가 아닌 색 값은 글자 그대로 둔다' do
      expect(render_effects('[color=red]a[/color] [color=#zzz]b[/color] [color=#ff00]c[/color]'))
        .to eq '<p>[color=red]a[/color] [color=#zzz]b[/color] [color=#ff00]c[/color]</p>'
      expect(render_effects('[color=#f00" onmouseover="x]a[/color]')).to_not include('<span')
    end

    it '닫지 않거나 짝이 없는 표시는 글자 그대로 둔다' do
      expect(render_effects('[color=#f00]안 닫음')).to eq '<p>[color=#f00]안 닫음</p>'
      expect(render_effects('닫기만[/bg]')).to eq '<p>닫기만[/bg]</p>'
    end

    it '엇갈린 색 표시는 태그가 엇갈리지 않게 그대로 둔다' do
      expect(render_effects('[color=#f00]a[bg=#fff]b[/color]c[/bg]'))
        .to eq '<p>[color=#f00]a<span class="fx-bg" data-fx-bg="#fff">b[/color]c</span></p>'
    end

    it '굵게와 색이 엇갈리면 굵게를 글자로 둔다' do
      expect(render_effects('**a [color=#f00]b** c[/color]'))
        .to eq '<p>**a <span class="fx-color" data-fx-color="#f00">b** c</span></p>'
    end

    it '줄을 넘는 색은 쓰지 않는다' do
      expect(render_effects("[color=#f00]첫 줄\n둘째 줄[/color]")).to eq '<p>[color=#f00]첫 줄<br />둘째 줄[/color]</p>'
    end

    it '색은 3겹까지만 겹친다(웹 화면에서 글자가 사라지지 않게)' do
      html = render_effects('[color=#111][bg=#222][color=#333][bg=#444]안녕[/bg][/color][/bg][/color]')

      expect(html.scan('<span').size).to eq 3
      expect(html).to include('[bg=#444]안녕[/bg]')
    end

    it '색 안에서 링크로 끝나도 닫는 표시를 링크가 먹지 않는다' do
      html = render_effects('[color=#f00]https://example.com/page[/color] 뒤')

      expect(html).to include('href="https://example.com/page"')
      expect(html).to start_with('<p><span class="fx-color" data-fx-color="#f00"><a ')
      expect(html).to end_with('</a></span> 뒤</p>')
    end

    it '효과를 안 쓰는 글(프로필 소개 등)의 링크는 그대로다' do
      expect(TextFormatter.new('https://example.com/a[/color]').to_s).to include('href="https://example.com/a[/color"')
    end

    it '코드 안의 색 표시는 그대로 둔다' do
      expect(render_effects('`[color=#f00]a[/color]`')).to eq '<p><code>[color=#f00]a[/color]</code></p>'
    end
  end

  describe '링크·멘션·해시태그' do
    it '링크 안의 기호는 바꾸지 않는다' do
      html = render_effects('https://example.com/a__b__c*d*e 보기')

      expect(html).to include('href="https://example.com/a__b__c*d*e"')
      expect(html).to_not include('<u>')
      expect(html).to_not include('<em>')
    end

    # 해시태그는 링크가 아니라 글자 그대로 남는다(#71)
    it '효과 안에 링크·해시태그가 있어도 된다' do
      html = render_effects('**보기 #태그 https://example.com**')

      expect(html).to start_with('<p><strong>보기 #태그 <a href=')
      expect(html).to_not include('hashtag')
      expect(html).to end_with('</a></strong></p>')
    end

    it '해시태그 안의 기호도 효과로 바꾸지 않는다' do
      html = render_effects('#a__b__c 보기')

      expect(html).to include('#a__b__c')
      expect(html).to_not include('<u>')
    end

    it '멘션도 효과 안에 넣을 수 있다' do
      account = Fabricate(:account, username: 'alice')
      html = render_effects('*@alice 안녕*', preloaded_accounts: [account])

      expect(html).to start_with('<p><em><span class="h-card"')
      expect(html).to end_with(' 안녕</em></p>')
    end
  end

  describe '인용' do
    it '"> "로 시작하는 연속된 줄을 하나의 인용으로 묶는다' do
      expect(render_effects("앞 줄\n> 인용 1\n> **인용 2**\n뒤 줄"))
        .to eq '<p>앞 줄</p><blockquote><p>인용 1<br /><strong>인용 2</strong></p></blockquote><p>뒤 줄</p>'
    end

    it '빈 줄은 문단을 나눈다' do
      expect(render_effects("> 인용\n\n본문\n둘째 줄"))
        .to eq '<blockquote><p>인용</p></blockquote><p>본문<br />둘째 줄</p>'
    end

    it '">" 뒤에 공백이 없으면 인용이 아니다(이모티콘 보호)' do
      expect(render_effects('>_< 아파')).to eq '<p>&gt;_&lt; 아파</p>'
      expect(render_effects(">.<\n> 인용")).to eq '<p>&gt;.&lt;</p><blockquote><p>인용</p></blockquote>'
    end

    it '꺾쇠만 있는 줄은 인용 안의 빈 줄이다' do
      expect(render_effects("> a\n>\n> b")).to eq '<blockquote><p>a<br /><br />b</p></blockquote>'
    end

    it '줄 가운데의 ">"는 인용이 아니다' do
      expect(render_effects('3 > 2')).to eq '<p>3 &gt; 2</p>'
    end
  end

  describe '효과를 쓰지 않는 글' do
    it '공식 출력과 같다' do
      text = "첫 줄\n둘째 줄\n\n새 문단 https://example.com #태그"

      expect(render_effects(text)).to eq TextFormatter.new(text).to_s
    end

    it 'text_effects 옵션이 없으면 기호를 그대로 둔다(프로필 소개 등)' do
      expect(TextFormatter.new('**굵게**').to_s).to eq '<p>**굵게**</p>'
    end
  end

  describe '게시물 본문' do
    it '로컬 게시물 내용에 효과를 적용한다' do
      status = Fabricate(:status, text: '**굵게** > 아님')

      expect(ApplicationController.helpers.status_content_format(status)).to eq '<p><strong>굵게</strong> &gt; 아님</p>'
    end
  end
end
