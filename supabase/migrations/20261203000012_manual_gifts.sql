-- Gifts a Finance Admin records by hand (cash and checks), alongside card and bank gifts made online.
alter type pay_method add value if not exists 'cash';
alter type pay_method add value if not exists 'check';
alter table donations add column given_on date not null default current_date;
alter table donations add column note text not null default '';
alter table donations add column recorded_by text not null default '';
