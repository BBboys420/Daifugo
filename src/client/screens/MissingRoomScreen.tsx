export function MissingRoomScreen({ message }: { message: string }) {
  return (
    <main className="landing">
      <section>
        <h1>入室できません</h1>
        <p className="error" role="alert">
          {message}
        </p>
        <a className="primary" href="/">
          トップへ戻る
        </a>
      </section>
    </main>
  );
}
