import React, { useState, useMemo, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Smile } from 'lucide-react';

interface EmojiPickerProps {
  onEmojiSelect: (emoji: string) => void;
}

const RECENTS_KEY = 'emoji-recents';
const MAX_RECENTS = 16;

const emojiCategories: Record<string, string[]> = {
  'Smileys & People': [
    '😀','😃','😄','😁','😆','😅','🤣','😂','🙂','🙃','😉','😊','😇','🥰','😍','🤩',
    '😘','😗','😚','😙','🥲','😋','😛','😜','🤪','😝','🤑','🤗','🤭','🤫','🤔','🫡',
    '🤐','🤨','😐','😑','😶','🫥','😏','😒','🙄','😬','🤥','😌','😔','😪','🤤','😴',
    '😷','🤒','🤕','🤢','🤮','🥴','😵','🤯','🤠','🥳','🥸','😎','🤓','🧐','😕','🫤',
    '😟','🙁','☹️','😮','😯','😲','😳','🥺','🥹','😦','😧','😨','😰','😥','😢','😭',
    '😱','😖','😣','😞','😓','😩','😫','🥱','😤','😡','😠','🤬','😈','👿','💀','☠️',
    '💩','🤡','👹','👺','👻','👽','👾','🤖','😺','😸','😹','😻','😼','😽','🙀','😿','😾',
  ],
  'Gestures & Body': [
    '👋','🤚','🖐️','✋','🖖','🫱','🫲','🫳','🫴','👌','🤌','🤏','✌️','🤞','🫰',
    '🤟','🤘','🤙','👈','👉','👆','🖕','👇','☝️','🫵','👍','👎','✊','👊','🤛','🤜',
    '👏','🙌','🫶','👐','🤲','🤝','🙏','💪','🦾','🦿','🦵','🦶','👂','🦻','👃',
    '🧠','🫀','🫁','🦷','🦴','👀','👁️','👅','👄','🫦',
  ],
  'Hearts & Symbols': [
    '❤️','🧡','💛','💚','💙','💜','🖤','🤍','🤎','💔','❣️','💕','💞','💓','💗',
    '💖','💘','💝','💟','♥️','❤️‍🔥','❤️‍🩹','💯','💢','💥','💫','💦','💨',
    '🕳️','💬','👁️‍🗨️','🗨️','🗯️','💭','💤','✨','⭐','🌟','💫','🔥','🎯',
    '✅','❌','⚡','♻️','🔔','🎵','🎶','🏆','🥇','🥈','🥉','🏅','🎖️',
  ],
  'Objects & Tech': [
    '📱','💻','🖥️','🖨️','⌨️','🖱️','💾','💿','📀','📷','📸','📹','🎥','📺',
    '📚','📖','📝','✏️','🖊️','🖋️','✒️','📄','📋','📊','📈','📉','🗂️','📁',
    '📂','🔒','🔓','🔑','🗝️','🔨','🪛','🔧','🪜','💡','🔦','🕯️','🪔',
    '🎮','🕹️','🎲','♟️','🎭','🎨','🧵','🪡','🧶','🪢','👓','🕶️','🥽','🧪',
  ],
  'Nature & Weather': [
    '🌱','🌿','🍀','🌳','🌲','🌴','🌵','🌾','🌻','🌺','🌸','🌼','🌷','💐',
    '🌹','🥀','🪻','🪷','🪹','🪺','🍄','🐾','🌍','🌎','🌏','🌕','🌖','🌗',
    '🌘','🌑','🌒','🌓','🌔','🌙','🌚','🌝','🌞','⭐','🌟','🌠','🌌',
    '☁️','⛅','🌤️','🌥️','🌦️','🌧️','⛈️','🌩️','🌨️','❄️','☃️','⛄','🌪️','🌈','☀️',
  ],
  'Food & Drink': [
    '🍎','🍊','🍋','🍌','🍉','🍇','🍓','🫐','🍈','🍒','🍑','🥭','🍍','🥥',
    '🥝','🍅','🥑','🍆','🥔','🥕','🌽','🌶️','🫑','🥒','🥬','🥦','🧄','🧅',
    '🍄','🥜','🫘','🌰','🍞','🥐','🥖','🫓','🥨','🥯','🥞','🧇','🧀','🍖',
    '🍗','🥩','🥓','🍔','🍟','🍕','🌭','🥪','🌮','🌯','🫔','🥙','🧆','🥚',
    '☕','🍵','🫖','🧋','🍺','🍻','🥂','🍷','🥃','🍹','🧃','🥤','🧊',
  ],
};

const allEmojis = Object.values(emojiCategories).flat();

function getRecents(): string[] {
  try {
    return JSON.parse(localStorage.getItem(RECENTS_KEY) || '[]');
  } catch {
    return [];
  }
}

function addRecent(emoji: string) {
  const recents = getRecents().filter(e => e !== emoji);
  recents.unshift(emoji);
  localStorage.setItem(RECENTS_KEY, JSON.stringify(recents.slice(0, MAX_RECENTS)));
}

const EmojiPicker: React.FC<EmojiPickerProps> = ({ onEmojiSelect }) => {
  const [search, setSearch] = useState('');
  const [recents, setRecents] = useState(getRecents);

  const filtered = useMemo(() => {
    if (!search.trim()) return null;
    const q = search.toLowerCase();
    return allEmojis.filter(e => e.includes(q));
  }, [search]);

  const handleSelect = useCallback((emoji: string) => {
    addRecent(emoji);
    setRecents(getRecents());
    onEmojiSelect(emoji);
  }, [onEmojiSelect]);

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon">
          <Smile className="h-4 w-4" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80 p-0" align="end">
        <div className="p-2 border-b">
          <Input
            placeholder="Search emoji..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="h-8 text-sm"
          />
        </div>
        <ScrollArea className="h-64">
          <div className="p-2 space-y-3">
            {filtered ? (
              <div>
                <div className="grid grid-cols-8 gap-1">
                  {filtered.length > 0 ? filtered.map(emoji => (
                    <Button
                      key={emoji}
                      variant="ghost"
                      size="sm"
                      className="h-8 w-8 p-0 hover:bg-muted"
                      onClick={() => handleSelect(emoji)}
                    >
                      <span className="text-lg">{emoji}</span>
                    </Button>
                  )) : (
                    <p className="col-span-8 text-xs text-muted-foreground text-center py-4">No results</p>
                  )}
                </div>
              </div>
            ) : (
              <>
                {recents.length > 0 && (
                  <div>
                    <h4 className="text-xs font-semibold mb-1 text-muted-foreground">Recent</h4>
                    <div className="grid grid-cols-8 gap-1">
                      {recents.map(emoji => (
                        <Button
                          key={`recent-${emoji}`}
                          variant="ghost"
                          size="sm"
                          className="h-8 w-8 p-0 hover:bg-muted"
                          onClick={() => handleSelect(emoji)}
                        >
                          <span className="text-lg">{emoji}</span>
                        </Button>
                      ))}
                    </div>
                  </div>
                )}
                {Object.entries(emojiCategories).map(([category, emojis]) => (
                  <div key={category}>
                    <h4 className="text-xs font-semibold mb-1 text-muted-foreground">{category}</h4>
                    <div className="grid grid-cols-8 gap-1">
                      {emojis.map(emoji => (
                        <Button
                          key={emoji}
                          variant="ghost"
                          size="sm"
                          className="h-8 w-8 p-0 hover:bg-muted"
                          onClick={() => handleSelect(emoji)}
                        >
                          <span className="text-lg">{emoji}</span>
                        </Button>
                      ))}
                    </div>
                  </div>
                ))}
              </>
            )}
          </div>
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
};

export default EmojiPicker;
