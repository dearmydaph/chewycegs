create or replace function public.chewy_rename_joiner(p_old text,p_new text,p_version bigint)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare r public.chewy_portal_state%rowtype; changed integer; k text; field_name text; replacements jsonb;
begin
 if p_old is null or p_new is null or p_old !~ '^@[a-z0-9_.]{1,30}$' or p_new !~ '^@[a-z0-9_.]{1,30}$' or p_old=p_new then
  return jsonb_build_object('error','Informe um novo @ válido.');
 end if;
 select * into r from public.chewy_portal_state where id=1 for update;
 if not found or r.version is distinct from p_version then return jsonb_build_object('error','Dados atualizados em outra sessão. Recarregue e tente novamente.'); end if;
 if exists(select 1 from public.profiles where username=p_new) then return jsonb_build_object('error','Este @ já está cadastrado.'); end if;
 foreach k in array array['items','history','reviews','credits','lateFees','lateReviews'] loop
  field_name:=case when k='credits' then 'handle' else 'joiner' end;
  if exists(select 1 from jsonb_array_elements(coalesce(r.payload->k,'[]'::jsonb)) a where a->>field_name=p_new) then return jsonb_build_object('error','O novo @ já possui registros. Não é possível mesclar contas.'); end if;
  select coalesce(jsonb_agg(case when a.value->>field_name=p_old then jsonb_set(a.value,array[field_name],to_jsonb(p_new),false) else a.value end order by a.ordinality),'[]'::jsonb) into replacements from jsonb_array_elements(coalesce(r.payload->k,'[]'::jsonb)) with ordinality a(value,ordinality);
  r.payload:=jsonb_set(r.payload,array[k],replacements,true);
 end loop;
 update public.profiles set username=p_new where username=p_old and role='member';
 get diagnostics changed=row_count;
 if changed<>1 then return jsonb_build_object('error','Joiner não encontrado.'); end if;
 update public.chewy_portal_state set payload=r.payload,version=r.version+1 where id=1;
 return jsonb_build_object('ok',true,'version',r.version+1);
 exception when unique_violation then return jsonb_build_object('error','Este @ já está cadastrado.');
end;
$$;
revoke all on function public.chewy_rename_joiner(text,text,bigint) from public,anon,authenticated;
grant execute on function public.chewy_rename_joiner(text,text,bigint) to service_role;
grant update(username) on public.profiles to service_role;