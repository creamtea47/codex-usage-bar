//! AppKit owns the menu and its keyboard navigation. Only the read-only
//! summary rows get custom views, so no WebView is needed in lightweight mode.
use super::summary::{Quota, Summary};
use crate::domain::settings::Language;
use objc2::{msg_send, rc::Retained, runtime::NSObjectProtocol, sel, MainThreadMarker};
use objc2_app_kit::{
    NSAutoresizingMaskOptions as Resize, NSBox, NSBoxType, NSColor, NSFont, NSImage,
    NSLineBreakMode, NSMenu, NSTextAlignment, NSTextField, NSTitlePosition, NSView,
};
use objc2_foundation::{NSPoint, NSRect, NSSize, NSString};

const WIDTH: f64 = 316.0;
const PAD: f64 = 8.0;
const CONTENT: f64 = WIDTH - 2.0 * PAD;

pub(super) fn decorate(tray: &tauri::tray::TrayIcon, summary: Summary, language: Language) {
    // Tauri schedules this closure on the main thread. Keep every AppKit
    // reference inside it and leave the text menu intact if it isn't available.
    let result = tray.with_inner_tray_icon(move |icon| {
        let mtm = MainThreadMarker::new()?;
        let menu = icon.ns_status_item()?.menu(mtm)?;
        apply(&menu, &summary, language, mtm)
    });
    if !matches!(result, Ok(Some(()))) {
        log::warn!("无法应用原生托盘样式，使用文字菜单。");
    }
}

fn apply(menu: &NSMenu, data: &Summary, language: Language, mtm: MainThreadMarker) -> Option<()> {
    let has_heading = data.email.is_some() || data.plan.is_some();
    let count = (usize::from(has_heading) + data.notices.len() + data.quotas.len()) as isize;
    // Summary, separator, show, settings, separator, quit. AppKit raises an
    // exception on out-of-bounds indices, even though itemAtIndex is nullable.
    if menu.numberOfItems() != count + 5 {
        return None;
    }
    let mut index = 0;
    let mut add_row = |view: Retained<NSView>| {
        // AppKit may widen a menu to fit its other items. Keep the card
        // centred as a unit so the progress track and fill scale together.
        let row = NSView::initWithFrame(mtm.alloc(), view.frame());
        row.setAutoresizingMask(Resize::ViewWidthSizable);
        view.setAutoresizingMask(Resize::ViewMinXMargin | Resize::ViewMaxXMargin);
        row.addSubview(&view);
        menu.itemAtIndex(index)?.setView(Some(&row));
        index += 1;
        Some(())
    };
    if has_heading {
        add_row(heading(data, mtm))?;
    }
    for notice in &data.notices {
        let row = container(26., mtm);
        let text = label(
            notice,
            &NSFont::systemFontOfSize(12.),
            &NSColor::labelColor(),
            mtm,
        );
        place(&row, &text, PAD, 13., CONTENT);
        add_row(row)?;
    }
    for quota in &data.quotas {
        add_row(quota_row(quota, language, mtm))?;
    }
    for (offset, symbol) in [(1, "macwindow"), (2, "gearshape"), (4, "power")] {
        if let Some(image) = NSImage::imageWithSystemSymbolName_accessibilityDescription(
            &NSString::from_str(symbol),
            None,
        ) {
            let item = menu.itemAtIndex(count + offset)?;
            item.setImage(Some(&image));
            // macOS 27 hides images by default. The public setter is newer
            // than objc2-app-kit 0.3.2. Its enum is an NSInteger (visible = 1).
            if item.respondsToSelector(sel!(setPreferredImageVisibility:)) {
                // SAFETY: checked the selector on this NSMenuItem on AppKit's main thread.
                let _: () = unsafe { msg_send![&*item, setPreferredImageVisibility: 1_isize] };
            }
        }
    }
    Some(())
}

fn rect(x: f64, y: f64, w: f64, h: f64) -> NSRect {
    NSRect::new(NSPoint::new(x, y), NSSize::new(w, h))
}

fn container(height: f64, mtm: MainThreadMarker) -> Retained<NSView> {
    NSView::initWithFrame(mtm.alloc(), rect(0., 0., WIDTH, height))
}

fn label(
    text: &str,
    font: &NSFont,
    color: &NSColor,
    mtm: MainThreadMarker,
) -> Retained<NSTextField> {
    let field = NSTextField::labelWithString(&NSString::from_str(text), mtm);
    field.setFont(Some(font));
    field.setTextColor(Some(color));
    field.setUsesSingleLineMode(true);
    field.setLineBreakMode(NSLineBreakMode::ByTruncatingTail);
    field.sizeToFit();
    field
}

fn place(view: &NSView, field: &NSTextField, x: f64, center: f64, width: f64) {
    let height = field.frame().size.height;
    field.setFrame(rect(x, (center - height / 2.).round(), width, height));
    view.addSubview(field);
}

fn pill(view: &NSView, frame: NSRect, color: &NSColor, mtm: MainThreadMarker) {
    let shape = NSBox::initWithFrame(mtm.alloc(), frame);
    shape.setBoxType(NSBoxType::Custom);
    shape.setTitlePosition(NSTitlePosition::NoTitle);
    shape.setBorderWidth(0.);
    shape.setCornerRadius(frame.size.height.min(frame.size.width) / 2.);
    shape.setFillColor(color);
    view.addSubview(&shape);
}

fn heading(data: &Summary, mtm: MainThreadMarker) -> Retained<NSView> {
    let view = container(32., mtm);
    let font = NSFont::systemFontOfSize(12.);
    let color = NSColor::secondaryLabelColor();
    let mut available = CONTENT;
    if let Some(plan) = &data.plan {
        let badge = label(plan, &font, &NSColor::labelColor(), mtm);
        let width = (badge.frame().size.width + 14.).min(100.);
        let x = if data.email.is_some() {
            WIDTH - PAD - width
        } else {
            PAD
        };
        pill(
            &view,
            rect(x, 6., width, 20.),
            &NSColor::quaternaryLabelColor(),
            mtm,
        );
        badge.setAlignment(NSTextAlignment::Center);
        place(&view, &badge, x, 16., width);
        available -= width + 8.;
    }
    if let Some(email) = &data.email {
        let field = label(email, &font, &color, mtm);
        field.setLineBreakMode(NSLineBreakMode::ByTruncatingMiddle);
        place(&view, &field, PAD, 16., available);
    }
    view
}

fn quota_row(q: &Quota, language: Language, mtm: MainThreadMarker) -> Retained<NSView> {
    let zh = language == Language::ZhCn;
    let foot = if q.target.is_some() || q.reset.is_some() {
        23.
    } else {
        0.
    };
    let view = container(foot + 52., mtm);
    let title = q.title.as_str();
    let name = label(
        title,
        &NSFont::boldSystemFontOfSize(14.),
        &NSColor::labelColor(),
        mtm,
    );
    name.setToolTip(Some(&NSString::from_str(title)));
    place(&view, &name, PAD, foot + 31., CONTENT - 88.);
    let accent = if q.remaining <= 20 || q.target.is_some_and(|target| q.remaining < target) {
        NSColor::systemOrangeColor()
    } else {
        NSColor::systemGreenColor()
    };
    let percent = label(
        &format!("{}%", q.remaining),
        &NSFont::boldSystemFontOfSize(24.),
        &accent,
        mtm,
    );
    percent.setAlignment(NSTextAlignment::Right);
    place(&view, &percent, WIDTH - PAD - 86., foot + 31., 86.);
    pill(
        &view,
        rect(PAD, foot + 5., CONTENT, 6.),
        &NSColor::quaternaryLabelColor(),
        mtm,
    );
    if q.remaining > 0 {
        let fill = CONTENT * f64::from(q.remaining) / 100.;
        pill(&view, rect(PAD, foot + 5., fill, 6.), &accent, mtm);
    }
    let caption = NSFont::systemFontOfSize(11.5);
    let secondary = NSColor::secondaryLabelColor();
    if let Some(target) = q.target {
        let hint = if zh { "建议保留" } else { "Target" };
        let text = label(&format!("{hint} ≥ {target}%"), &caption, &secondary, mtm);
        place(&view, &text, PAD, 11., 116.);
    }
    if let Some(reset) = &q.reset {
        let text = label(reset, &caption, &secondary, mtm);
        text.setAlignment(NSTextAlignment::Right);
        place(&view, &text, PAD + 116., 11., CONTENT - 116.);
    }
    view
}
