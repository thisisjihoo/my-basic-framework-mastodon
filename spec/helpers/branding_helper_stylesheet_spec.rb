# frozen_string_literal: true

require 'rails_helper'

RSpec.describe BrandingHelper do
  describe '#branding_stylesheet_tag' do
    let(:public_dir) { Pathname.new(Dir.mktmpdir) }

    before { allow(Rails).to receive(:public_path).and_return(public_dir) }
    after { FileUtils.remove_entry(public_dir) }

    it 'links the branding stylesheet with its modified time' do
      FileUtils.mkdir_p(public_dir.join('branding'))
      File.write(public_dir.join('branding', 'branding.css'), 'html{}')

      expect(helper.branding_stylesheet_tag).to match(%r{href="/branding/branding\.css\?v=\d+"})
    end

    it 'adds nothing when the file is missing, so the page still renders' do
      expect(helper.branding_stylesheet_tag).to be_nil
    end
  end
end
