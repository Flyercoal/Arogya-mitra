import 'package:arogyamitra/api.dart';
import 'package:arogyamitra/i18n_strings.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('translations fall back to English, then to the key', () {
    expect(tr('en', 'call_112'), 'Call 112');
    expect(tr('hi', 'vital_bp'), isNot('vital_bp'));
    expect(tr('ta', 'vitals_title'), tr('en', 'vitals_title')); // not translated yet → English
    expect(tr('en', 'no_such_key'), 'no_such_key');
  });

  test('date helpers', () {
    expect(fmtTime('08:30'), '8:30 AM');
    expect(fmtTime('20:05'), '8:05 PM');
    expect(fmtTime('00:00'), '12:00 AM');
    expect(addDays('2026-12-31', 1), '2027-01-01');
    expect(dow('2026-12-13'), 0); // a Sunday
    expect(fmtWhen('2026-12-11 07:45'), '11 Dec, 07:45');
  });
}
