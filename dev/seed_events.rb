# Local test data for the ohm-events panel. Run with:
#   bundle exec rails runner /ohm-events-dev/seed_events.rb   (SEED_USER=mapper1 for osm-dev)
user = User.find_by!(:display_name => ENV.fetch("SEED_USER", "mapper"))

changeset = Changeset.new(:user => user, :created_at => Time.now.utc, :num_changes => 0, :closed_at => Time.now.utc + 1.hour)
changeset.tags = { "comment" => "Seed data for ohm-events" }
changeset.save_with_tags!

xml = <<~XML
  <osmChange version="0.6">
    <create>
      <node id="-1" changeset="#{changeset.id}" lat="47.6005" lon="-122.3340"/>
      <node id="-2" changeset="#{changeset.id}" lat="47.6005" lon="-122.3330"/>
      <node id="-3" changeset="#{changeset.id}" lat="47.6012" lon="-122.3330"/>
      <node id="-4" changeset="#{changeset.id}" lat="47.6012" lon="-122.3340"/>
      <way id="-5" changeset="#{changeset.id}">
        <nd ref="-1"/><nd ref="-2"/><nd ref="-3"/><nd ref="-4"/><nd ref="-1"/>
        <tag k="building" v="yes"/>
        <tag k="name" v="Occidental Hotel"/>
        <tag k="start_date" v="1861"/>
        <tag k="start_event" v="Soon after its founding, Seattle needed a central hotel."/>
        <tag k="end_date" v="1883"/>
        <tag k="end_event" v="demolition, to make way for the next Occidental Hotel"/>
      </way>
      <relation id="-6" changeset="#{changeset.id}">
        <member type="way" ref="-5" role=""/>
        <tag k="type" v="event"/>
        <tag k="event" v="fire"/>
        <tag k="name" v="Kitchen fire"/>
        <tag k="start_date" v="1870-02-14"/>
      </relation>
      <relation id="-7" changeset="#{changeset.id}">
        <member type="way" ref="-5" role="outer"/>
        <tag k="type" v="multipolygon"/>
        <tag k="name" v="Not an event"/>
      </relation>
    </create>
  </osmChange>
XML

result = DiffReader.new(xml, changeset).commit
changeset.update!(:closed_at => Time.now.utc)
way_id = result.to_s[/<way old_id="-5" new_id="(\d+)"/, 1]
puts "Way created: http://localhost:3000/way/#{way_id}"
