# frozen_string_literal: true

# 커뮤 서버: 게시물 텍스트 효과.
#
#   **굵게**  → <strong>     __밑줄__    → <u>
#   *기울임*  → <em>         ~~~취소선~~~ → <del>
#   `코드`    → <code>       > 인용     → <blockquote>(줄 맨 앞)
#
# TextFormatter가 HTML 이스케이프를 끝낸 텍스트에 적용한다. 링크·멘션·해시태그는
# 자리표시(placeholder)로 바꿔 둔 상태라 그 안의 기호는 바뀌지 않는다.
# 만드는 태그는 공식 sanitizer와 화면이 허용하는 태그(strong u em del code blockquote)뿐이다.
module TextEffects
  module_function

  PLACEHOLDER_REGEX = /\u0000(\d+)\u0000/

  # 기호 바로 안쪽에 공백이 있으면 효과로 보지 않는다(예: "2 * 3 * 4").
  # 한 줄 안에서만 짝을 찾는다.
  # 닫는 기호 뒤에 같은 기호가 더 있으면 더 바깥쪽 짝으로 본다(예: "**굵게 *기울임***").
  INLINE_RULES = [
    [/\*\*(?=\S)(.+?)(?<=\S)\*\*(?!\*)/, 'strong'],
    [/__(?=\S)(.+?)(?<=\S)__(?!_)/, 'u'],
    # 취소선은 물결 3개. 물결 1·2개는 흔히 쓰는 표현(예: "안녕~~")이라 효과로 보지 않는다.
    [/(?<!~)~~~(?=[^\s~])(.+?)(?<=[^\s~])~~~(?!~)/, 'del'],
    [/(?<!\*)\*(?=[^\s*])(.+?)(?<=[^\s*])\*(?!\*)/, 'em'],
  ].freeze

  CODE_REGEX  = /`([^`\n]+)`/
  # 꺾쇠 뒤에 공백이 있어야 인용이다. ">_<", ">.<" 같은 이모티콘은 그대로 둔다.
  QUOTE_REGEX = /\A&gt; /
  EFFECT_TAG_REGEX = %r{<(/?)(strong|u|del|em)>}

  def placeholder(index)
    "\u0000#{index}\u0000"
  end

  # @param [String] escaped HTML 이스케이프된 텍스트(자리표시 포함)
  # @param [Array<String>] placeholders 자리표시에 들어갈 HTML
  # @return [String] 줄바꿈(\n)을 그대로 둔 HTML
  def apply_inline(escaped, placeholders)
    placeholders = placeholders.dup

    # 코드 안에서는 다른 효과를 쓰지 않도록 먼저 자리표시로 바꾼다.
    html = escaped.gsub(CODE_REGEX) do
      placeholders << "<code>#{Regexp.last_match(1)}</code>"
      placeholder(placeholders.size - 1)
    end

    INLINE_RULES.each do |regex, tag|
      html = html.gsub(regex) do |match|
        inner = Regexp.last_match(1)
        # 앞 규칙이 만든 태그와 엇갈리면(예: "**a *b** c*") 효과를 넣지 않고 글자 그대로 둔다.
        balanced_tags?(inner) ? "<#{tag}>#{inner}</#{tag}>" : match
      end
    end

    restore(html, placeholders)
  end

  # 효과 태그가 안에서 모두 짝을 이루는지
  def balanced_tags?(html)
    stack = []

    html.scan(EFFECT_TAG_REGEX) do |closing, tag|
      if closing.empty?
        stack.push(tag)
      elsif stack.pop != tag
        return false
      end
    end

    stack.empty?
  end

  def quote_lines?(html)
    html.split("\n").any? { |line| quote_line?(line) }
  end

  # simple_format과 같은 방식(빈 줄 = 문단, 줄바꿈 = <br />)으로 문단을 만들되,
  # "> "로 시작하는 연속된 줄은 <blockquote>로 묶는다.
  def paragraphs(html)
    html.split(/\n\s*\n/).map do |block|
      block.split("\n").chunk_while { |a, b| quote_line?(a) == quote_line?(b) }.map do |lines|
        if quote_line?(lines.first)
          "<blockquote><p>#{lines.map { |line| line.sub(QUOTE_REGEX, '') }.join('<br />')}</p></blockquote>"
        else
          "<p>#{lines.join('<br />')}</p>"
        end
      end.join
    end.join
  end

  def quote_line?(line)
    QUOTE_REGEX.match?(line)
  end

  def restore(html, placeholders)
    # 코드 자리표시 안에 링크 자리표시가 들어 있을 수 있어서 바뀌지 않을 때까지 되돌린다.
    loop do
      restored = html.gsub(PLACEHOLDER_REGEX) { placeholders[Regexp.last_match(1).to_i] }
      return restored if restored == html

      html = restored
    end
  end
end
