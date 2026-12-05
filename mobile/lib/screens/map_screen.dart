import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';
import 'package:provider/provider.dart';
import '../api.dart';
import '../i18n.dart';
import '../services/location.dart';
import '../services/notifications.dart';
import '../state.dart';
import '../theme.dart';
import '../widgets.dart';

// Lideta (venue) as a fallback centre when location is off.
const _fallbackCenter = LatLng(9.0105, 38.7377);

class Zone {
  final String cell;
  final String kind;
  final String timeBand;
  final LatLng center;
  final int reporters;
  final List<String> categories;
  final List<String> notes;
  final List<LatLng> polygon;
  Zone.fromJson(Map<String, dynamic> j)
      : cell = j['cell'],
        kind = j['kind'],
        timeBand = j['timeBand'],
        center = LatLng((j['lat'] as num).toDouble(), (j['lng'] as num).toDouble()),
        reporters = j['reporters'],
        categories = List<String>.from(j['categories'] ?? []),
        notes = List<String>.from(j['notes'] ?? []),
        polygon = (j['polygon'] as List).map((p) => LatLng((p[1] as num).toDouble(), (p[0] as num).toDouble())).toList();
}

class MapScreen extends StatefulWidget {
  /// true when shown as a tab inside the main shell (the shell provides the header).
  final bool embedded;
  const MapScreen({super.key, this.embedded = false});
  @override
  State<MapScreen> createState() => _MapScreenState();
}

class _MapScreenState extends State<MapScreen> {
  final mapCtrl = MapController();
  LatLng? me;
  String band = 'now';
  List<Zone> zones = [];
  List<LatLng> route = [];
  String? routeInfo;
  bool walking = false;
  StreamSubscription? _walkSub;
  final Set<String> _warned = {};
  String? dangerBanner;

  @override
  void initState() {
    super.initState();
    _locate();
  }

  @override
  void dispose() {
    _walkSub?.cancel();
    super.dispose();
  }

  Future<void> _locate() async {
    final pos = await LocationService.current();
    if (!mounted) return;
    if (pos != null) {
      setState(() => me = LatLng(pos.latitude, pos.longitude));
      try {
        mapCtrl.move(me!, 16);
      } catch (_) {} // map not laid out yet; initialCenter is used instead
    }
    await _loadZones();
  }

  Future<void> _loadZones() async {
    final c = me ?? _fallbackCenter;
    try {
      final res = await api.get('/api/places/zones?lat=${c.latitude}&lng=${c.longitude}&radius=5000&band=$band');
      setState(() => zones = (res['items'] as List).map((z) => Zone.fromJson(z)).toList());
    } catch (e) {
      if (mounted) toast(context, errorText(e));
    }
  }

  // ── walking mode: zone check happens HERE on the phone; the position is never uploaded ──
  void _toggleWalking(bool on) async {
    setState(() => walking = on);
    _walkSub?.cancel();
    if (!on) return;
    if (!await LocationService.ensurePermission()) {
      setState(() => walking = false);
      return;
    }
    if (!mounted) return;
    toast(context, tr('map_walking_on'));
    if (band != 'now') {
      band = 'now';
      await _loadZones();
    }
    _walkSub = LocationService.stream(distanceFilterM: 10).listen((p) {
      final pos = LatLng(p.latitude, p.longitude);
      setState(() => me = pos);
      _checkDanger(pos);
    });
  }

  void _checkDanger(LatLng pos) {
    const dist = Distance();
    for (final z in zones.where((z) => z.kind == 'danger')) {
      final d = dist.as(LengthUnit.Meter, pos, z.center);
      if (d < 120 && !_warned.contains(z.cell)) {
        _warned.add(z.cell);
        HapticFeedback.heavyImpact();
        final what = z.categories.map((c) => tr('cat_$c')).join(', ');
        setState(() => dangerBanner = '${tr('map_danger_near')}: $what');
        Notifications.show(9100, tr('map_danger_near'), what, urgent: true);
      }
      if (d > 250) _warned.remove(z.cell);
    }
  }

  Future<void> _routeTo(LatLng dest) async {
    final from = me;
    if (from == null) {
      toast(context, tr('sos_no_location'));
      return;
    }
    try {
      final res = await api.post('/api/places/route', {
        'from': {'lat': from.latitude, 'lng': from.longitude},
        'to': {'lat': dest.latitude, 'lng': dest.longitude},
        'mode': 'walk',
      });
      if (!mounted) return;
      if (res['available'] != true) {
        toast(context, tr('map_route_none'));
        return;
      }
      setState(() {
        route = (res['geometry'] as List).map((p) => LatLng((p[1] as num).toDouble(), (p[0] as num).toDouble())).toList();
        routeInfo = tr('map_route_info', {
          'km': ((res['distanceM'] as num) / 1000).toStringAsFixed(1),
          'min': ((res['durationS'] as num) / 60).round(),
          'n': res['avoidedZones'],
        });
      });
    } catch (e) {
      if (mounted) toast(context, errorText(e));
    }
  }

  void _onLongPress(LatLng point) {
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
      builder: (_) => _RateSheet(point: point, onRoute: () => _routeTo(point), onSaved: _loadZones),
    );
  }

  void _showZone(Zone z) {
    showModalBottomSheet(
      context: context,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
      builder: (_) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(20),
          child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [
              Icon(z.kind == 'danger' ? Icons.warning_amber_rounded : Icons.verified_user_outlined,
                  color: z.kind == 'danger' ? AlenColors.danger : AlenColors.sage),
              const SizedBox(width: 8),
              Text(z.kind == 'danger' ? tr('map_danger') : tr('map_safe'), style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700)),
              const Spacer(),
              Chip(label: Text(tr('band_${z.timeBand}'))),
            ]),
            const SizedBox(height: 8),
            Wrap(spacing: 6, children: [for (final c in z.categories) Chip(label: Text(tr('cat_$c')))]),
            const SizedBox(height: 8),
            Text(tr('map_reports', {'n': z.reporters}), style: const TextStyle(color: AlenColors.muted)),
            for (final n in z.notes) Padding(padding: const EdgeInsets.only(top: 6), child: Text('“$n”')),
            const SizedBox(height: 12),
            OutlinedButton.icon(
              onPressed: () {
                Navigator.pop(context);
                _onLongPress(z.center);
              },
              icon: const Icon(Icons.rate_review_outlined),
              label: Text(tr('map_rate_here')),
            ),
          ]),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final bands = ['now', 'all', 'morning', 'day', 'evening', 'night'];
    return Scaffold(
      appBar: widget.embedded ? null : AppBar(title: Text(tr('map_title'))),
      body: Stack(children: [
        FlutterMap(
          mapController: mapCtrl,
          options: MapOptions(initialCenter: me ?? _fallbackCenter, initialZoom: 15, onLongPress: (_, p) => _onLongPress(p)),
          children: [
            TileLayer(urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', userAgentPackageName: 'et.alen.app'),
            PolygonLayer(polygons: [
              for (final z in zones)
                Polygon(
                  points: z.polygon,
                  color: (z.kind == 'danger' ? AlenColors.danger : AlenColors.sage).withValues(alpha: 0.30),
                  borderColor: z.kind == 'danger' ? AlenColors.danger : AlenColors.sage,
                  borderStrokeWidth: 2,
                ),
            ]),
            if (route.isNotEmpty) PolylineLayer(polylines: [Polyline(points: route, strokeWidth: 6, color: AlenColors.plum)]),
            MarkerLayer(markers: [
              for (final z in zones)
                Marker(
                  point: z.center,
                  width: 36,
                  height: 36,
                  child: GestureDetector(
                    onTap: () => _showZone(z),
                    child: Icon(z.kind == 'danger' ? Icons.warning_rounded : Icons.verified_user,
                        color: z.kind == 'danger' ? AlenColors.danger : AlenColors.sage, size: 30),
                  ),
                ),
              if (me != null)
                Marker(
                  point: me!,
                  width: 22,
                  height: 22,
                  child: Container(
                    decoration: BoxDecoration(color: AlenColors.plum, shape: BoxShape.circle, border: Border.all(color: Colors.white, width: 3)),
                  ),
                ),
            ]),
            const RichAttributionWidget(attributions: [TextSourceAttribution('OpenStreetMap contributors')]),
          ],
        ),
        Positioned(
          top: 8,
          left: 8,
          right: 8,
          child: Column(children: [
            SizedBox(
              height: 40,
              child: ListView(scrollDirection: Axis.horizontal, children: [
                for (final b in bands)
                  Padding(
                    padding: const EdgeInsets.only(right: 6),
                    child: ChoiceChip(
                      label: Text(b == 'now' ? tr('map_now') : b == 'all' ? tr('map_all_times') : tr('band_$b')),
                      selected: band == b,
                      labelStyle: TextStyle(color: band == b ? Colors.white : AlenColors.plumDark),
                      onSelected: (_) {
                        setState(() => band = b);
                        _loadZones();
                      },
                    ),
                  ),
              ]),
            ),
            if (dangerBanner != null)
              Padding(
                padding: const EdgeInsets.only(top: 6),
                child: InfoBanner(dangerBanner!, icon: Icons.warning_amber_rounded, color: Colors.white, background: AlenColors.danger,
                    onTap: () => setState(() => dangerBanner = null)),
              ),
            if (routeInfo != null)
              Padding(
                padding: const EdgeInsets.only(top: 6),
                child: InfoBanner(routeInfo!, icon: Icons.route, onTap: () => setState(() {
                  route = [];
                  routeInfo = null;
                })),
              ),
          ]),
        ),
        Positioned(
          left: 12,
          right: 12,
          bottom: 16,
          child: SectionCard(
            padding: const EdgeInsets.fromLTRB(16, 6, 8, 6),
            child: Row(children: [
              const Icon(Icons.directions_walk, color: AlenColors.plum),
              const SizedBox(width: 8),
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
                  Text(tr('map_walking_mode'), style: const TextStyle(fontWeight: FontWeight.w700)),
                  Text(tr('map_rate_hint'), style: const TextStyle(fontSize: 12, color: AlenColors.muted)),
                ]),
              ),
              Switch(value: walking, activeThumbColor: AlenColors.plum, onChanged: _toggleWalking),
              IconButton(icon: const Icon(Icons.my_location, color: AlenColors.plum), onPressed: _locate),
            ]),
          ),
        ),
      ]),
    );
  }
}

class _RateSheet extends StatefulWidget {
  final LatLng point;
  final VoidCallback onRoute;
  final Future<void> Function() onSaved;
  const _RateSheet({required this.point, required this.onRoute, required this.onSaved});
  @override
  State<_RateSheet> createState() => _RateSheetState();
}

class _RateSheetState extends State<_RateSheet> {
  String kind = 'danger';
  String? category;
  String timeBand = _currentBand();
  final noteCtrl = TextEditingController();
  bool busy = false;

  static String _currentBand() {
    final h = DateTime.now().toUtc().add(const Duration(hours: 3)).hour;
    if (h >= 5 && h < 10) return 'morning';
    if (h >= 10 && h < 17) return 'day';
    if (h >= 17 && h < 21) return 'evening';
    return 'night';
  }

  Future<void> _save() async {
    if (category == null) return;
    setState(() => busy = true);
    try {
      final res = await api.post('/api/places/reports', {
        'location': {'lat': widget.point.latitude, 'lng': widget.point.longitude},
        'kind': kind,
        'category': category,
        'timeBand': timeBand,
        if (noteCtrl.text.trim().isNotEmpty) 'note': noteCtrl.text.trim(),
      });
      if (!mounted) return;
      final min = context.read<AppState>().meta['zoneMinReporters'] ?? 3;
      Navigator.pop(context);
      toast(context, res['counted'] == true ? tr('map_rated_thanks', {'n': min}) : tr('map_rated_already'));
      await widget.onSaved();
    } catch (e) {
      if (mounted) toast(context, errorText(e));
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final meta = context.read<AppState>().meta;
    final cats = List<String>.from((kind == 'danger' ? meta['dangerCategories'] : meta['safeCategories']) ??
        (kind == 'danger' ? ['harassment', 'assault', 'robbery', 'poor_lighting', 'isolated', 'other'] : ['well_lit', 'busy', 'police_nearby', 'safe_haven', 'other']));
    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.of(context).viewInsets.bottom),
      child: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(20),
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Text(tr('map_rate_place'), style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w700, color: AlenColors.plumDark)),
            const SizedBox(height: 12),
            SegmentedButton<String>(
              segments: [
                ButtonSegment(value: 'danger', label: Text(tr('map_danger')), icon: const Icon(Icons.warning_amber_rounded)),
                ButtonSegment(value: 'safe', label: Text(tr('map_safe')), icon: const Icon(Icons.verified_user_outlined)),
              ],
              selected: {kind},
              onSelectionChanged: (s) => setState(() {
                kind = s.first;
                category = null;
              }),
            ),
            const SizedBox(height: 12),
            Wrap(spacing: 8, runSpacing: 8, children: [
              for (final c in cats)
                ChoiceChip(
                  label: Text(tr('cat_$c')),
                  selected: category == c,
                  labelStyle: TextStyle(color: category == c ? Colors.white : AlenColors.plumDark),
                  onSelected: (_) => setState(() => category = c),
                ),
            ]),
            const SizedBox(height: 12),
            Text(tr('map_when'), style: const TextStyle(fontWeight: FontWeight.w700)),
            const SizedBox(height: 6),
            Wrap(spacing: 8, children: [
              for (final b in ['morning', 'day', 'evening', 'night'])
                ChoiceChip(
                  label: Text(tr('band_$b')),
                  selected: timeBand == b,
                  labelStyle: TextStyle(color: timeBand == b ? Colors.white : AlenColors.plumDark),
                  onSelected: (_) => setState(() => timeBand = b),
                ),
            ]),
            const SizedBox(height: 12),
            TextField(controller: noteCtrl, maxLength: 280, maxLines: 2, decoration: InputDecoration(hintText: tr('map_note'))),
            const SizedBox(height: 8),
            FilledButton(onPressed: busy || category == null ? null : _save, child: Text(tr('save'))),
            const SizedBox(height: 8),
            OutlinedButton.icon(
              onPressed: () {
                Navigator.pop(context);
                widget.onRoute();
              },
              icon: const Icon(Icons.route),
              label: Text(tr('map_route_to_here')),
            ),
          ]),
        ),
      ),
    );
  }
}
