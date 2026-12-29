-- =============================================================================
-- 002_storage_documents.sql
-- Private Storage bucket & RLS policies for project documents
-- =============================================================================

-- 1. Create private bucket 'project-documents'
insert into storage.buckets (id, name, public)
values ('project-documents', 'project-documents', false)
on conflict (id) do nothing;

-- 2. Storage RLS: Project members (and admins) can read files stored under <project_id>/...
drop policy if exists "storage_project_docs_select" on storage.objects;
create policy "storage_project_docs_select"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'project-documents'
    and public.can_access_project(((storage.foldername(name))[1])::uuid)
  );

-- 3. Storage RLS: Project members (and admins) can upload files into <project_id>/...
drop policy if exists "storage_project_docs_insert" on storage.objects;
create policy "storage_project_docs_insert"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'project-documents'
    and public.can_access_project(((storage.foldername(name))[1])::uuid)
  );

-- 4. Storage RLS: Admins, managers in the project, or file uploader can delete
drop policy if exists "storage_project_docs_delete" on storage.objects;
create policy "storage_project_docs_delete"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'project-documents'
    and (
      public.is_admin()
      or (
        public.is_admin_or_manager()
        and public.can_access_project(((storage.foldername(name))[1])::uuid)
      )
      or owner = auth.uid()
    )
  );
