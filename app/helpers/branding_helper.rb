# frozen_string_literal: true

module BrandingHelper
  # 커뮤 서버: 글꼴·색·둥글기·로고를 정하는 파일. 빌드 밖(public/)에 두어 파일만 바꾸면 바로 바뀐다.
  BRANDING_STYLESHEET = 'branding/branding.css'

  # 파일이 없으면 아무것도 넣지 않는다(기본 디자인으로 뜬다). 바꾼 뒤 캐시가 남지 않게 수정 시각을 붙인다.
  def branding_stylesheet_tag
    path = Rails.public_path.join(BRANDING_STYLESHEET)
    return unless path.file?

    tag.link(rel: 'stylesheet', href: "/#{BRANDING_STYLESHEET}?v=#{path.mtime.to_i}", media: 'all')
  rescue SystemCallError
    nil
  end

  # 커뮤 서버: 우리 로고(public/branding/branding.css의 --brand-logo). 정하지 않았으면 보이지 않는다.
  def brand_logo_tag
    tag.span(class: 'brand-logo', 'aria-hidden': true)
  end

  def logo_as_symbol(version = :icon)
    case version
    when :icon
      _logo_as_symbol_icon
    when :wordmark
      _logo_as_symbol_wordmark
    end
  end

  def _logo_as_symbol_wordmark
    tag.svg(viewBox: '0 0 261 66', class: 'logo logo--wordmark') do
      tag.title('Mastodon') +
        tag.use(href: '#logo-symbol-wordmark')
    end
  end

  def _logo_as_symbol_icon
    tag.svg(tag.use(href: '#logo-symbol-icon'), viewBox: '0 0 79 79', class: 'logo logo--icon')
  end

  def render_logo
    image_tag(frontend_asset_path('images/logo.svg'), alt: 'Mastodon', class: 'logo logo--icon')
  end
end
